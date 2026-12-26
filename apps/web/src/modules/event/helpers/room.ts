import { MINUTE_MS, type Json, ROOM_ERROR, ROOM_STATE, type RoomView } from '@kataar/shared';
import {
  ENTRY_REFUSAL,
  type EntryRefusal,
  ROOM_STEP,
} from '@/modules/event/constants/waiting-room';
import type { RoomStep } from '@/modules/event/types/event';
import type { StoredPlace, RoomKnowledge, CallSample } from '@/modules/event/types/helpers';

/** The place, with the draw it is for. Null when that was another one: the queue was lost and started anew, and nobody has a place in it. */
export const placeForDraw = (place: StoredPlace, commitment: string): StoredPlace | null => {
  if (place.draw === undefined) {
    return { ...place, draw: commitment };
  }
  return place.draw === commitment ? place : null;
};

export const roomStep = (
  { isBuyerKnown, hasJoined, isTurnOver, view, position, turn, peoplePerMinute }: RoomKnowledge,
  now: number,
): RoomStep => {
  if (!isBuyerKnown) {
    return { name: ROOM_STEP.ASKING };
  }
  if (turn) {
    return now < Date.parse(turn.expiresAt)
      ? { name: ROOM_STEP.INSIDE, until: turn.expiresAt }
      : { name: ROOM_STEP.OVER };
  }
  if (isTurnOver) {
    return { name: ROOM_STEP.OVER };
  }
  if (!hasJoined) {
    return { name: ROOM_STEP.OUTSIDE, soldOut: view?.state === ROOM_STATE.SOLD_OUT };
  }
  if (!view) {
    return { name: ROOM_STEP.ASKING };
  }
  switch (view.state) {
    case ROOM_STATE.CLOSED:
      return { name: ROOM_STEP.ASKING };
    case ROOM_STATE.WAITING:
      return view.opensAt && now < Date.parse(view.opensAt)
        ? { name: ROOM_STEP.LOBBY }
        : { name: ROOM_STEP.DRAWING };
    case ROOM_STATE.SOLD_OUT:
    case ROOM_STATE.OPEN:
      return position === null
        ? { name: ROOM_STEP.DRAWING }
        : stepAtPosition(position, view, peoplePerMinute);
  }
};

const stepAtPosition = (
  position: number,
  { state, called }: Json<RoomView>,
  peoplePerMinute: number | null,
): RoomStep => {
  const ahead = Math.max(0, position - called - 1);
  if (state === ROOM_STATE.SOLD_OUT) {
    return { name: ROOM_STEP.SOLD_OUT, number: position, ahead };
  }
  if (position <= called) {
    return { name: ROOM_STEP.CALLED };
  }
  return {
    name: ROOM_STEP.IN_QUEUE,
    number: position,
    ahead,
    minutes: peoplePerMinute === null ? null : Math.max(1, Math.ceil(ahead / peoplePerMinute)),
  };
};

/** Whoever was called, and is not in. Also while nothing is free: a turn that is running goes on after a reload, and one that is over ends. */
export const canEnter = (step: RoomStep, called: number): boolean =>
  step.name === ROOM_STEP.CALLED || (step.name === ROOM_STEP.SOLD_OUT && step.number <= called);

/** Whether they may be inside, as far as the page knows. A turn that runs goes on after a reload, and it takes a moment to hear of it. */
export const mayBeInside = (step: RoomStep, called: number): boolean =>
  step.name === ROOM_STEP.ASKING || step.name === ROOM_STEP.DRAWING || canEnter(step, called);

export const toEntryRefusal = (code: string | null): EntryRefusal => {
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
export const RATE_LIMIT_WAIT_MS = 10_000;

/** Right after the first one joins, the gate may not know the room yet. After so many answers in a row there is none. */
const MISSES_UNTIL_GONE = 3;
export const countMisses = (status: number | null, misses: number): number =>
  status === 404 ? misses + 1 : 0;
export const isRoomGone = (misses: number): boolean => misses === MISSES_UNTIL_GONE;

/** How long back the pace is measured, so that it follows a queue that speeds up. */
const PACE_WINDOW_MS = 2 * MINUTE_MS;
const MIN_PACE_WINDOW_MS = 10_000;

/** The samples of the last minutes, with one from the latest answer. While nobody is called there are none. */
export const addCallSample = (samples: CallSample[], latest: Json<RoomView>): CallSample[] => {
  if (latest.state !== ROOM_STATE.OPEN) {
    return [];
  }
  const at = Date.parse(latest.now);
  const recent = samples.filter((sample) => sample.at > at - PACE_WINDOW_MS);
  return [...recent, { at, called: latest.called }];
};

export const calculatePeoplePerMinute = (samples: CallSample[]): number | null => {
  const [first, last] = [samples[0], samples.at(-1)];
  if (!first || !last || last.at - first.at < MIN_PACE_WINDOW_MS || last.called <= first.called) {
    return null;
  }
  return ((last.called - first.called) / (last.at - first.at)) * MINUTE_MS;
};

/**
 * Milliseconds. `chance`, from 0 to 1, spreads a crowd whose pages would otherwise all ask in the same moment. `hasSalesOpened`
 * when the event itself says so, whatever the room says.
 */
export const getPollDelay = (
  view: Json<RoomView> | null,
  now: number,
  chance: number,
  hasSalesOpened = false,
): number => {
  switch (view?.state) {
    case ROOM_STATE.WAITING: {
      const untilOpening = view.opensAt && !hasSalesOpened ? Date.parse(view.opensAt) - now : 0;
      return Math.min(30_000, Math.max(1_000, untilOpening)) + chance * 2_000;
    }
    case ROOM_STATE.OPEN:
      return 4_000 + chance * 2_000;
    case ROOM_STATE.SOLD_OUT:
    case ROOM_STATE.CLOSED:
      return 10_000 + chance * 5_000;
    case undefined:
      return 2_000 + chance * 2_000;
  }
};
