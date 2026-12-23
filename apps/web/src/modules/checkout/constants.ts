/** While a payment settles or the time has just run out, the answer is about to change. Otherwise only another tab can change it. */
export const SETTLING_POLL_MS = 2_000;
export const IDLE_POLL_MS = 15_000;
/** After an answer that did not come; up to twice as long by chance, so that everyone does not come back at once. */
export const RETRY_MS = 3_000;
/** One lost answer is nothing to worry anyone with. */
export const MISSES_TO_TELL = 2;

/** From then on a buyer who has paid is told that they need not stay. */
export const LONG_CONFIRMATION_MS = 30_000;

/** Seconds left from which the clock presses. */
export const URGENT = 60;
