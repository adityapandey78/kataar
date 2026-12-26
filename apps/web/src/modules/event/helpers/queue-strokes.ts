export const MAX_STROKES = 40;
/** Up to this many people, everyone has a stroke. After that, a queue twice as long is two strokes longer. */
const ONE_STROKE_EACH_UNTIL = 8;

/** What a queue looks like from inside: far away, a thousand people more hardly show. So it keeps moving visibly from the first to the last. */
export const countStrokes = (ahead: number) =>
  ahead <= ONE_STROKE_EACH_UNTIL
    ? ahead
    : Math.min(MAX_STROKES, ONE_STROKE_EACH_UNTIL + 2 * Math.log2(ahead / ONE_STROKE_EACH_UNTIL));
