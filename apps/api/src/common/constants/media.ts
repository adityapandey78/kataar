/** A file of a few kilobytes can unfold to more than a server holds. */
export const MAX_PICTURE_PIXELS = 40_000_000;
/** WebP goes no further. */
export const MAX_PICTURE_SIDE = 16_383;
/** A hundred events a year, each with a poster, 30 performers and 12 sponsors, and what replaced some of these. */
export const MAX_FILES_PER_ORGANIZATION = 5_000;
/** One organizer's at a time, so that the others wait for ten pictures and not for five thousand. */
export const MAX_CHECKING_PER_ORGANIZATION = 10;

/** A file nobody uses is deleted this long after it was sent: whoever fills in a form needs a while. */
export const UNUSED_FILE_MS = 24 * 60 * 60 * 1000;
