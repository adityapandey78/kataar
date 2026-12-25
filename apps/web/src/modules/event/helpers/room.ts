import type { Json, RoomAdmission, RoomView } from '@kataar/shared';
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
    return { name: 'asking' };
  }
  if (turn) {
    return now < Date.parse(turn.expiresAt)
      ? { name: 'inside', until: turn.expiresAt }
      : { name: 'over' };
  }
  if (turnOver) {
    return { name: 'over' };
  }
  if (!joined) {
    return { name: 'outside', soldOut: view?.state === 'sold_out' };
  }
  switch (view?.state) {
    case undefined:
    case 'closed': // the page is about to say so itself
      return { name: 'asking' };
    case 'waiting':
      return view?.opensAt && now < Date.parse(view.opensAt)
        ? { name: 'lobby' }
        : { name: 'drawing' };
    case 'sold_out':
    case 'open': {
      if (position === null) {
        return { name: 'drawing' };
      }
      const ahead = Math.max(0, position - view!.called - 1);
      if (view!.state === 'sold_out') {
        return { name: 'sold_out', number: position, ahead };
      }
      if (position <= view!.called) {
        return { name: 'called' };
      }
      return {
        name: 'line',
        number: position,
        ahead,
        minutes: pace === null ? null : Math.max(1, Math.ceil(ahead / pace)),
      };
    }
  }
};

/** Whoever was called, and is not in. Also while nothing is free: a turn that is running goes on after a reload, and one that is over ends. */
export const mayEnter = (step: RoomStep, called: number): boolean =>
  step.name === 'called' || (step.name === 'sold_out' && step.number <= called);

/** Whether they may be inside, as far as the page knows. A turn that runs goes on after a reload, and it takes a moment to hear of it. */
export const mayBeInside = (step: RoomStep, called: number): boolean =>
  step.name === 'asking' || step.name === 'drawing' || mayEnter(step, called);

/** What it means when the gate does not let in someone who was called. */
export const whenRefused = (code: string | null): 'turn_over' | 'place_lost' | 'try_again' => {
  switch (code) {
    case 'room.place_used':
      return 'turn_over';
    case 'room.place_refused':
      return 'place_lost';
    // Full for a moment, not their turn after all, or no answer. Also when it says that sales are closed, which it says of a room it
    // has lost too: which of the two it is, the page hears when it asks for the room
    default:
      return 'try_again';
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
    case 'waiting':
      return (
        Math.min(
          30_000,
          Math.max(1_000, view.opensAt && !isOpen ? Date.parse(view.opensAt) - now : 0),
        ) +
        chance * 2_000
      );
    case 'open':
      return 4_000 + chance * 2_000;
    case 'sold_out':
    case 'closed':
      return 10_000 + chance * 5_000;
    case undefined:
      return 2_000 + chance * 2_000;
  }
};
