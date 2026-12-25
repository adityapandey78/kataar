export interface Queue {
  /** Not called yet. */
  waiting: number;
  /** Choosing seats now. */
  inside: number;
  /** Called a moment ago and not here yet. */
  expected: number;
  placesLeft: number;
  /** People a second, as far as we know what the API can take. */
  rate: number;
  /** The p99 of the slowest API process for this event, 0 when nobody is holding seats. Null when no API reports the event. */
  slowestHoldMs: number | null;
}

export const FIRST_RATE = 10;
/** Buyers who may choose seats for one event at the same time. */
const MAX_INSIDE = 20_000;
/** The promise in PLAN.md, 2: a hold takes less than this. */
const SLOW_MS = 50;
const STEP = 10;

/** Nobody is let in to find nothing: each of them wants at least one place. */
export const capacity = (placesLeft: number) => Math.min(MAX_INSIDE, placesLeft);

/** The API's speed decides: a little more every second while holds are quick, half as many when they are not. */
export const nextCall = ({
  waiting,
  inside,
  expected,
  placesLeft,
  rate,
  slowestHoldMs,
}: Queue): {
  call: number;
  rate: number;
} => {
  if (slowestHoldMs === null) {
    return { call: 0, rate };
  }
  const room = Math.max(0, capacity(placesLeft) - inside - expected);
  const wanted = Math.min(room, waiting);
  if (slowestHoldMs > SLOW_MS) {
    const half = Math.max(1, Math.floor(rate / 2));
    return { call: Math.min(half, wanted), rate: half };
  }
  return { call: Math.min(rate, wanted), rate: wanted >= rate ? rate + STEP : rate };
};
