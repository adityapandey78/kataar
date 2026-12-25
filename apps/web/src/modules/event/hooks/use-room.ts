'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type Json,
  positionOf,
  ROOM_STATE,
  type RoomAdmission,
  type RoomView,
} from '@kataar/shared';
import { announceDone, announceFailed } from '@/common/helpers/operation';
import { useServerClock } from '@/common/hooks/use-server-time';
import { ApiError } from '@/common/services/api';
import type { EventDetails } from '@/common/types/event';
import type { Viewer } from '@/common/types/viewer';
import { ENTRY_REFUSAL, ROOM_STEP } from '@/modules/event/constants/waiting-room';
import {
  forgetPlace,
  keepPlace,
  type KeptPlace,
  keptPlace,
} from '@/modules/event/helpers/place-store';
import {
  askAgainIn,
  isGone,
  mayBeInside,
  mayEnter,
  missesAfter,
  PACE_MS,
  peopleAMinute,
  placeIn,
  roomStep,
  type Sample,
  SLOWED_MS,
  whenRefused,
} from '@/modules/event/helpers/room';
import { joinSays, whyNotJoined } from '@/modules/event/helpers/says';
import { CROWD_MS } from '@/modules/event/hooks/use-event';
import { getRoomPass } from '@/modules/event/services/event-api';
import { enterRoom, getRoom, takePlace } from '@/modules/event/services/gate-api';
import type { Problem, RoomStep } from '@/modules/event/types';

interface Options {
  running: boolean;
  viewer: Viewer;
  /** Whether it is known who is looking. */
  asked: boolean;
  onClosed(): void;
  /** Something is not as the event says: asks for it again. */
  lookAgain(withinMs?: number): void;
  onSignedOut(): void;
  /** Null once it is no longer true. */
  onError(problem: Problem | null): void;
  /** Sends a request, and once more with a solved check when the API asks for one. */
  passing<Answer>(send: (check?: string) => Promise<Answer>): Promise<Answer>;
}

/** What the toast is about: joining again takes the place of having failed to. */
const JOINING = {};

const codeOf = (failure: unknown) => (failure instanceof ApiError ? failure.code : null);
const statusOf = (failure: unknown) => (failure instanceof ApiError ? failure.status : null);

/** The buyer's way through the event's waiting room, from joining it to choosing seats. */
export const useRoom = (
  storeSlug: string,
  event: EventDetails,
  { running, viewer, asked, onClosed, lookAgain, onSignedOut, onError, passing }: Options,
) => {
  const eventId = event.id;
  const email = viewer?.email ?? null;
  // Undefined until this device has been asked
  const [place, setPlace] = useState<KeptPlace | null | undefined>();
  const [view, setView] = useState<Json<RoomView> | null>(null);
  const [position, setPosition] = useState<{ of: string; is: number } | null>(null);
  const [turn, setTurn] = useState<Json<RoomAdmission> | null>(null);
  const [turnOver, setTurnOver] = useState(false);
  const [pace, setPace] = useState<number | null>(null);
  const [joining, setJoining] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const samples = useRef<Sample[]>([]);
  const now = useServerClock(view?.now ?? event.now, running);

  const [placeOf, setPlaceOf] = useState<string | null | undefined>();
  if (asked && placeOf !== email) {
    setPlaceOf(email);
    setPlace(email ? keptPlace(eventId, email) : null);
    setTurn(null);
    setTurnOver(false);
  }

  // The draw is the same for everyone, and each browser works out its own position from it
  const drawn = place && view?.draw ? `${place.number}:${view.draw.size}:${view.draw.seed}` : null;
  useEffect(() => {
    if (!drawn) {
      return;
    }
    let current = true;
    const [number, size, seed] = drawn.split(':') as [string, string, string];
    void positionOf(Number(number), { seed, size: Number(size) }).then(
      (is) => current && setPosition({ of: drawn, is }),
    );
    return () => {
      current = false;
    };
  }, [drawn]);

  const step: RoomStep = roomStep(
    {
      asked: asked && place !== undefined,
      joined: Boolean(place),
      turnOver,
      view,
      position: position?.of === drawn ? (position?.is ?? null) : null,
      turn,
      pace,
    },
    now,
  );
  const { name } = step;

  /** They have bought, or the gate says that their time is up. */
  const endTurn = useCallback(() => {
    setPlace(null);
    setTurn(null);
    setTurnOver(true);
  }, []);

  // The device remembers what this page knows, until the place is used up
  const kept = name === ROOM_STEP.OVER ? null : place;
  useEffect(() => {
    if (!email || kept === undefined) {
      return;
    }
    if (kept) {
      keepPlace(eventId, email, kept);
    } else {
      forgetPlace(eventId);
    }
  }, [kept, email, eventId]);

  // Whoever is inside has nothing to ask the room
  const asking = running && name !== ROOM_STEP.INSIDE;
  const number = place?.number;
  // With batches the room may wait for the next one while sales have long opened
  const isOpen = event.salesOpenAt === null && event.batches.length === 0;
  useEffect(() => {
    if (!asking) {
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    let expected = number !== undefined;
    let misses = 0;
    const ask = async () => {
      let latest: Json<RoomView> | null = null;
      try {
        latest = await getRoom(eventId);
        if (stopped) {
          return;
        }
        expected = true;
        misses = 0;
        const at = Date.parse(latest.now);
        samples.current =
          latest.state === ROOM_STATE.OPEN
            ? [
                ...samples.current.filter((sample) => sample.at > at - PACE_MS),
                { at, called: latest.called },
              ]
            : [];
        setPace(peopleAMinute(samples.current));
        setView(latest);
        const { commitment } = latest;
        setPlace((current) => current && placeIn(current, commitment));
        setReconnecting(false);
        if (latest.state === ROOM_STATE.CLOSED) {
          onClosed();
        }
      } catch (failure) {
        if (stopped) {
          return;
        }
        misses = missesAfter(statusOf(failure), misses);
        setReconnecting(misses === 0);
        // As long as nobody has joined, there is none
        if (expected && isGone(misses)) {
          setPlace(null);
          // Switched off by the organizer, or lost with everyone's places. All who wait find out in the same moment
          lookAgain(CROWD_MS);
        }
      }
      timer = setTimeout(
        () => void ask(),
        askAgainIn(latest, latest ? Date.parse(latest.now) : 0, Math.random(), isOpen),
      );
    };
    void ask();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [asking, eventId, number, isOpen, onClosed, lookAgain]);

  // Their turn begins when they see it: time that runs in a hidden tab would be lost
  const calledPlace = view && mayEnter(step, view.called) ? place?.place : undefined;
  useEffect(() => {
    if (!calledPlace) {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let entering = false;
    const enter = async () => {
      if (entering || document.visibilityState !== 'visible') {
        return;
      }
      clearTimeout(timer);
      entering = true;
      try {
        const admitted = await enterRoom(eventId, calledPlace);
        if (!stopped) {
          setTurn(admitted);
        }
      } catch (failure) {
        if (stopped) {
          return;
        }
        switch (whenRefused(codeOf(failure))) {
          case ENTRY_REFUSAL.TURN_OVER:
            return endTurn();
          case ENTRY_REFUSAL.PLACE_LOST:
            return setPlace(null);
          case ENTRY_REFUSAL.TRY_AGAIN:
            timer = setTimeout(
              () => void enter(),
              statusOf(failure) === 429 ? SLOWED_MS : 4_000 + Math.random() * 2_000,
            );
        }
      } finally {
        entering = false;
      }
    };
    void enter();
    const look = () => void enter();
    document.addEventListener('visibilitychange', look);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [calledPlace, eventId, endTurn]);

  const join = async () => {
    if (!email) {
      return onSignedOut();
    }
    setJoining(true);
    onError(null);
    try {
      const { pass } = await passing((check) => getRoomPass(storeSlug, eventId, check));
      const taken = await takePlace(eventId, pass).catch(async (failure: unknown) => {
        if (statusOf(failure) !== 429) {
          throw failure;
        }
        // Too many of their pages asked at once. That passes, so it is only said when it did not
        await new Promise((resolve) => setTimeout(resolve, SLOWED_MS));
        return takePlace(eventId, pass);
      });
      samples.current = [];
      setTurnOver(false);
      setTurn(null);
      setPlace(taken);
      announceDone(JOINING, joinSays, view?.state === ROOM_STATE.OPEN || isOpen);
    } catch (failure) {
      switch (statusOf(failure)) {
        case 401:
          return onSignedOut();
        case 404:
        case 409:
          lookAgain();
      }
      announceFailed(JOINING, joinSays, failure);
      onError(whyNotJoined(failure)); // until the event says so itself
    } finally {
      setJoining(false);
    }
  };

  // As long as nobody has joined there is no room to ask, and the event knows it
  const opensAt = view ? view.opensAt : (event.salesOpenAt ?? event.nextTicketsAt);
  return {
    opensAt: opensAt !== null && now < Date.parse(opensAt) ? opensAt : null,
    now,
    room: { step, joining, reconnecting, onJoin: () => void join() },
    /** Not known yet, so what they have picked stays picked. */
    mayBeInside: mayBeInside(step, view?.called ?? 0),
    admission: name === ROOM_STEP.INSIDE ? (turn?.admission ?? null) : null,
    endTurn,
    /** Back to waiting, with the place they have: sales are not open after all. */
    leaveTurn: () => setTurn(null),
  };
};
