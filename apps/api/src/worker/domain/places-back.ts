import { ADMISSION_MS } from '@kataar/shared';

// When places of a sold out event count as back, and how many people hear of them.

/** A hold runs out and somebody else takes it, all day long. Only what nobody wanted for this long is worth a mail. */
const REST_MS = 30 * 1000;
/** With a waiting room they go to whoever is next in the queue, who has a whole turn to choose. */
const REST_BEHIND_A_QUEUE_MS = ADMISSION_MS + 2 * 60 * 1000;
/** Whoever was told has this long before the next ones hear of the same place. */
export const HEAD_START_MS = 10 * 60 * 1000;
/** About one event. */
export const ONCE_IN_MS = 24 * 60 * 60 * 1000;
/** In one transaction. The rest follow with the next look. */
const MOST_AT_ONCE = 500;
const LOOK_AGAIN_MS = 10 * 1000;

export interface Watch {
  since: Date;
  /** The fewest places that were free at any look since then. */
  least: number;
}

/** Null when none are free, and the wait begins anew. */
export const keepWatch = (before: Watch | null, free: number, now: Date): Watch | null => {
  if (free <= 0) {
    return null;
  }
  return before ? { ...before, least: Math.min(before.least, free) } : { since: now, least: free };
};

export const restedPlaces = (watch: Watch | null, now: Date, hasQueue: boolean): number => {
  const rest = hasQueue ? REST_BEHIND_A_QUEUE_MS : REST_MS;
  return watch && now.getTime() - watch.since.getTime() >= rest ? watch.least : 0;
};

/** One person for each place, so that nobody is called to a crowd in front of one seat. `toldJustNow` still have their head start. */
export const mayHear = (places: number, toldJustNow: number): number =>
  Math.min(Math.max(places - toldJustNow, 0), MOST_AT_ONCE);

/** Looking takes a tenth of the time at most, however many large events people wait for. Then it takes longer until places are noticed. */
export const lookAgainIn = (tookMs: number): number => Math.max(LOOK_AGAIN_MS, tookMs * 9);
