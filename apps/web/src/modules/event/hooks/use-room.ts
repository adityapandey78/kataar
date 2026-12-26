'use client';
import { useCallback, useRef, useState } from 'react';
import { type Json, ROOM_STATE, type RoomAdmission, type RoomView } from '@kataar/shared';
import { useServerClock } from '@/common/hooks/use-server-time';
import type { EventDetails } from '@/common/types/event';
import { REFETCH_SPREAD_MS, ROOM_STEP } from '@/modules/event/constants/waiting-room';
import { readStoredPlace } from '@/modules/event/helpers/place-store';
import {
  addCallSample,
  calculatePeoplePerMinute,
  canEnter,
  mayBeInside,
  placeForDraw,
  roomStep,
} from '@/modules/event/helpers/room';
import { useDrawnPosition } from '@/modules/event/hooks/use-drawn-position';
import { useJoinRoom } from '@/modules/event/hooks/use-join-room';
import { usePlaceStorage } from '@/modules/event/hooks/use-place-storage';
import { useRoomEntry } from '@/modules/event/hooks/use-room-entry';
import { useRoomPolling } from '@/modules/event/hooks/use-room-polling';
import type { CallSample, StoredPlace } from '@/modules/event/types/helpers';
import type { UseRoomOptions } from '@/modules/event/types/hooks';

export const useRoom = (
  storeSlug: string,
  event: EventDetails,
  {
    isRunning,
    viewer,
    isViewerKnown,
    onClosed,
    refetchEvent,
    onSignedOut,
    onError,
    runWithCheck,
  }: UseRoomOptions,
) => {
  const eventId = event.id;
  const email = viewer?.email ?? null;
  // Undefined until this device has been asked
  const [place, setPlace] = useState<StoredPlace | null | undefined>();
  const [view, setView] = useState<Json<RoomView> | null>(null);
  const [turn, setTurn] = useState<Json<RoomAdmission> | null>(null);
  const [isTurnOver, setIsTurnOver] = useState(false);
  const [peoplePerMinute, setPeoplePerMinute] = useState<number | null>(null);
  const samples = useRef<CallSample[]>([]);
  const now = useServerClock(view?.now ?? event.now, isRunning);

  const [placeOwner, setPlaceOwner] = useState<string | null | undefined>();
  if (isViewerKnown && placeOwner !== email) {
    setPlaceOwner(email);
    setPlace(email ? readStoredPlace(eventId, email) : null);
    setTurn(null);
    setIsTurnOver(false);
  }

  const position = useDrawnPosition(place?.number, view?.draw);
  const step = roomStep(
    {
      isBuyerKnown: isViewerKnown && place !== undefined,
      hasJoined: Boolean(place),
      isTurnOver,
      view,
      position,
      turn,
      peoplePerMinute,
    },
    now,
  );

  const endTurn = useCallback(() => {
    setPlace(null);
    setTurn(null);
    setIsTurnOver(true);
  }, []);
  const losePlace = useCallback(() => setPlace(null), []);

  usePlaceStorage(eventId, email, step.name === ROOM_STEP.OVER ? null : place);

  const handleAnswer = useCallback(
    (latest: Json<RoomView>) => {
      samples.current = addCallSample(samples.current, latest);
      setPeoplePerMinute(calculatePeoplePerMinute(samples.current));
      setView(latest);
      setPlace((current) => current && placeForDraw(current, latest.commitment));
      if (latest.state === ROOM_STATE.CLOSED) {
        onClosed();
      }
    },
    [onClosed],
  );
  const handleRoomGone = useCallback(() => {
    setPlace(null);
    // Switched off by the organizer, or lost with everyone's places. All who wait find out in the same moment
    refetchEvent(REFETCH_SPREAD_MS);
  }, [refetchEvent]);
  // With batches the room may wait for the next one while sales have long opened
  const hasSalesOpened = event.salesOpenAt === null && event.batches.length === 0;
  const isReconnecting = useRoomPolling(eventId, {
    // Whoever is inside has nothing to ask the room
    isRunning: isRunning && step.name !== ROOM_STEP.INSIDE,
    placeNumber: place?.number,
    hasSalesOpened,
    onAnswer: handleAnswer,
    onRoomGone: handleRoomGone,
  });

  const isCalled = view !== null && canEnter(step, view.called);
  useRoomEntry(eventId, isCalled ? place?.place : undefined, {
    onAdmitted: setTurn,
    onTurnOver: endTurn,
    onPlaceLost: losePlace,
  });

  const { isJoining, join } = useJoinRoom({
    storeSlug,
    eventId,
    isSignedIn: email !== null,
    areSalesOpen: view?.state === ROOM_STATE.OPEN || hasSalesOpened,
    onJoined: (newPlace) => {
      samples.current = [];
      setIsTurnOver(false);
      setTurn(null);
      setPlace(newPlace);
    },
    refetchEvent,
    onSignedOut,
    onError,
    runWithCheck,
  });

  // As long as nobody has joined there is no room to ask, and the event knows it
  const opensAt = view ? view.opensAt : (event.salesOpenAt ?? event.nextTicketsAt);
  return {
    opensAt: opensAt !== null && now < Date.parse(opensAt) ? opensAt : null,
    now,
    room: { step, isJoining, isReconnecting, onJoin: () => void join() },
    /** Not known yet, so what they have picked stays picked. */
    mayBeInside: mayBeInside(step, view?.called ?? 0),
    admission: step.name === ROOM_STEP.INSIDE ? (turn?.admission ?? null) : null,
    endTurn,
    /** Back to waiting, with the place they have: sales are not open after all. */
    leaveTurn: () => setTurn(null),
  };
};
