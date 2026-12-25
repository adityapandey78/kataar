/** A page asks when its buyer joins, and once they are called: when it is looked at, and then every 4 to 6 s until they are in. That is three times at most, so this is enough for three pages side by side. */
const ASKS = 10;
const WINDOW_MS = 10_000;

/** Answers how many seconds an account has to wait before it may ask again. 0 when it may ask now, and then this counts as asking. */
export const speedLimit = (now: () => number): ((buyerId: string) => number) => {
  let window = 0;
  // ponytail: counted in this process, so N gates allow N times as much, and any of them twice as much around the end of a window. If that
  // is too much, one count for all gates in Valkey replaces it, as the API has for addresses. That is one more question to Valkey each time.
  let asked = new Map<string, number>();
  return (buyerId) => {
    const at = now();
    const current = Math.floor(at / WINDOW_MS);
    if (current !== window) {
      window = current;
      asked = new Map(); // forgets everyone at once, however many they are
    }
    const times = (asked.get(buyerId) ?? 0) + 1;
    asked.set(buyerId, times);
    return times <= ASKS ? 0 : Math.ceil(((current + 1) * WINDOW_MS - at) / 1000);
  };
};
