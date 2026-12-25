/** A file of a few kilobytes can unfold to more than a server holds. */
export const MAX_PICTURE_PIXELS = 40_000_000;
/** WebP goes no further. */
export const MAX_PICTURE_SIDE = 16_383;
/** A poster, and what replaced it, for every event of a busy year. */
export const MAX_FILES_PER_ORGANIZATION = 500;
/** One organizer's at a time, so that the others wait for ten pictures and not for five hundred. */
export const MAX_CHECKING_PER_ORGANIZATION = 10;

/** A file nobody uses is deleted this long after it was sent: whoever fills in a form needs a while. */
export const UNUSED_FILE_MS = 24 * 60 * 60 * 1000;
