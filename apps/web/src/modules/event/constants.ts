/** Before asking again for live availability; doubled at random, so viewers do not all return at once. */
export const LIVE_RETRY_MS = 3_000;

/** With a map to choose from, a list longer than this is folded away. */
export const LONG_LIST = 12;

// The venue map, in pixels unless named otherwise
export const MARGIN = 18;
export const MOVE_MS = 420;
/** Below this many pixels a seat is too small to hit, so a tap goes closer instead of picking. */
export const PICK_SCALE = 18;
export const CLOSE_UP = 30;
/** A finger wobbles this many pixels during a tap. */
export const TAP_SLOP = 6;
export const BUTTON_ZOOM = 2;
/** Room a note needs to each side of its point, and above it. */
export const NOTE_REACH = 132;
export const NOTE_HEIGHT = 56;
