import { HOUR_MS } from '@kataar/shared';
const FIRST_MS = 5_000;
const MOST_MS = HOUR_MS;

/** Somebody is waiting in front of the first tries, and a storage that is down for longer needs no hammering. */
export const retryDelayMs = (tries: number): number =>
  Math.min(FIRST_MS * 2 ** (tries - 1), MOST_MS);
