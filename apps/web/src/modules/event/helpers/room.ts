import {
  type Json,
  ROOM_ERROR,
  ROOM_STATE,
  type RoomAdmission,
  type RoomView,
} from '@kataar/shared';
import {
  ENTRY_REFUSAL,
  type EntryRefusal,
  ROOM_STEP,
} from '@/modules/event/constants/waiting-room';
import type { KeptPlace } from '@/modules/event/helpers/place-store';
import type { RoomStep } from '@/modules/event/types';

/** What the page knows about the buyer and the room. */
export interface Known {
  /** Whether the session and this device have been asked for a place. */
  asked: boolean;
  joined: boolean;
  /** They were let in once, and their time ended or they bought. */
  turnOver: boolean;
  /** The last answer of the gate. */
  view: Json<RoomView> | null;
  /** Worked out from the draw. */
  position: number | null;
  turn: Json<RoomAdmission> | null;
  /** People called a minute. */
  pace: number | null;
}

/** The place, with the draw it is for. Null when that was another one: the queue was lost and started anew, and nobody has a place in it. */
export const placeIn = (place: KeptPlace, commitment: string): KeptPlace | null => {
  if (place.draw === undefined) {
    return { ...place, draw: commitment };
  }
  return place.draw === commitment ? place : null;
};

/** Where the buyer stands. The first rule that fits wins. */
export const roomStep = (
  { asked, joined, turnOver, view, position, turn, pace }: Known,
  now: number,
): RoomStep => {
  if (!asked) {
    return { name: ROOM_STEP.ASKING };
  }
  if (turn) {
    return now < Date.parse(turn.expiresAt)
      ? { name: ROOM_STEP.INSIDE, until: turn.expiresAt }
      : { name: ROOM_STEP.OVER };
  }
  if (turnOver) {
    return { name: ROOM_STEP.OVER };
  }
  if (!joined) {
    return { name: ROOM_STEP.OUTSIDE, soldOut: view?.state === ROOM_STATE.SOLD_OUT };
  }
  switch (view?.state) {
    case undefined:
    case ROOM_STATE.CLOSED: // the page is about to say so itself
      return { name: ROOM_STEP.ASKING };
    case ROOM_STATE.WAITING:
      return view?.opensAt && now < Date.parse(view.opensAt)
        ? { name: ROOM_STEP.LOBBY }
        : { name: ROOM_STEP.DRAWING };
    case ROOM_STATE.SOLD_OUT:
    case ROOM_STATE.OPEN: {
      if (position === null) {
        return { name: ROOM_STEP.DRAWING };
      }
      const ahead = Math.max(0, position - view!.called - 1);
      if (view!.state === ROOM_STATE.SOLD_OUT) {
        return { name: ROOM_STEP.SOLD_OUT, number: position, ahead };
      }
      if (position <= view!.called) {
        return { name: ROOM_STEP.CALLED };
      }
      return {
        name: ROOM_STEP.IN_QUEUE,
        number: position,
        ahead,
        minutes: pace === null ? null : Math.max(1, Math.ceil(ahead / pace)),
      };
    }
  }
};

/** Whoever was called, and is not in. Also while nothing is free: a turn that is running goes on after a reload, and one that is over ends. */
export const mayEnter = (step: RoomStep, called: number): boolean =>
  step.name === ROOM_STEP.CALLED || (step.name === ROOM_STEP.SOLD_OUT && step.number <= called);

/** Whether they may be inside, as far as the page knows. A turn that runs goes on after a reload, and it takes a moment to hear of it. */
export const mayBeInside = (step: RoomStep, called: number): boolean =>
  step.name === ROOM_STEP.ASKING || step.name === ROOM_STEP.DRAWING || mayEnter(step, called);

/** What it means when the gate does not let in someone who was called. */
export const whenRefused = (code: string | null): EntryRefusal => {
  switch (code) {
    case ROOM_ERROR.PLACE_USED:
      return ENTRY_REFUSAL.TURN_OVER;
    case ROOM_ERROR.PLACE_REFUSED:
      return ENTRY_REFUSAL.PLACE_LOST;
    // Full for a moment, not their turn after all, or no answer. Also when it says that sales are closed, which it says of a room it
    // has lost too: which of the two it is, the page hears when it asks for the room
    default:
      return ENTRY_REFUSAL.TRY_AGAIN;
  }
};

/**
 * How long to wait when the gate says that this account asks too often. ponytail: the most that its `retry-after` ever says, because a
 * browser hides that header from a page of another origin. Once the gate exposes it and `ApiError` carries it, wait for as long as it says.
 */
export const SLOWED_MS = 10_000;

/** Right after the first one joins, the gate may not know the room yet. After so many answers in a row there is none. */
const GONE_AFTER = 3;
export const missesAfter = (status: number | null, misses: number): number =>
  status === 404 ? misses + 1 : 0;
export const isGone = (misses: number): boolean => misses === GONE_AFTER;

export interface Sample {
  at: number;
  called: number;
}
/** How long back the pace is measured, so that it follows a line that speeds up. */
export const PACE_MS = 2 * 60_000;
const SHORTEST_LOOK_MS = 10_000;

export const peopleAMinute = (samples: Sample[]): number | null => {
  const [first, last] = [samples[0], samples.at(-1)];
  if (!first || !last || last.at - first.at < SHORTEST_LOOK_MS || last.called <= first.called) {
    return null;
  }
  return ((last.called - first.called) / (last.at - first.at)) * 60_000;
};

/**
 * Milliseconds. `chance`, from 0 to 1, spreads a crowd whose pages would otherwise all ask in the same moment. `isOpen`
 * when the event itself says that sales have opened, whatever the room says.
 */
export const askAgainIn = (
  view: Json<RoomView> | null,
  now: number,
  chance: number,
  isOpen = false,
): number => {
  switch (view?.state) {
    case ROOM_STATE.WAITING:
      return (
        Math.min(
          30_000,
          Math.max(1_000, view.opensAt && !isOpen ? Date.parse(view.opensAt) - now : 0),
        ) +
        chance * 2_000
      );
    case ROOM_STATE.OPEN:
      return 4_000 + chance * 2_000;
    case ROOM_STATE.SOLD_OUT:
    case ROOM_STATE.CLOSED:
      return 10_000 + chance * 5_000;
    case undefined:
      return 2_000 + chance * 2_000;
  }
};
