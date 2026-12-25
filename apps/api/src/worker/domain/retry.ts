const FIRST_MS = 5_000;
const MOST_MS = 60 * 60 * 1000;

/** Somebody is waiting in front of the first tries, and a storage that is down for longer needs no hammering. */
export const retryDelayMs = (tries: number): number =>
  Math.min(FIRST_MS * 2 ** (tries - 1), MOST_MS);
