import { DAY_MS, HOUR_MS } from '@kataar/shared';
/** A file of a few kilobytes can unfold to more than a server holds. */
export const MAX_PICTURE_PIXELS = 40_000_000;
/** WebP goes no further. */
export const MAX_PICTURE_SIDE = 16_383;
/** A hundred events a year, each with a poster, 30 performers and 12 sponsors, and what replaced some of these. */
export const MAX_FILES_PER_ORGANIZATION = 5_000;
/** One organizer's at a time, so that the others wait for ten pictures and not for five thousand. */
export const MAX_CHECKING_PER_ORGANIZATION = 10;

/** A trailer and some greetings for every event of a busy year. Each is up to 20 MB, and up to 200 MB while it waits to be prepared. */
export const MAX_VIDEOS_PER_ORGANIZATION = 200;
/** Each takes the worker up to some minutes, and there is one of it. */
export const MAX_CHECKING_VIDEOS = 3;

/** A file nobody uses is deleted this long after it was sent: whoever fills in a form needs a while. */
export const UNUSED_FILE_MS = DAY_MS;
/** Longer than the address is good that a video is sent to. */
export const UNSENT_VIDEO_MS = 2 * HOUR_MS;

/** In Valkey, for as long as there is a worker that can make videos. */
export const VIDEOS_ARE_ON = 'media:videos-are-on';

/** 4K, either way up. A frame lies unpacked in the memory, many at a time. */
export const MAX_VIDEO_PIXELS = 4_096 * 2_160;
export const MAX_VIDEO_SIDE = 4_096;
export const MIN_VIDEO_SIDE = 64;
/** Of all its pictures together: a minute of 4K at 30 a second. What phones film faster or slower than that is shorter, or more than 200 MB. */
export const MAX_VIDEO_PIXELS_IN_ALL = MAX_VIDEO_PIXELS * 30 * 61;
