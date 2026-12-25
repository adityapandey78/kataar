/** The most that are drawn. */
export const STROKES = 40;
/** Up to this many people, everyone has a stroke. After that, a line twice as long is two strokes longer. */
const ONE_EACH = 8;

/** What a line looks like from inside: far away, a thousand people more hardly show. So it keeps moving visibly from the first to the last. */
export const strokesFor = (ahead: number) =>
  Math.min(STROKES, ahead <= ONE_EACH ? ahead : ONE_EACH + 2 * Math.log2(ahead / ONE_EACH));
