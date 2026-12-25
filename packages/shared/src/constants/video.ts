/** What phones, cameras and editing programs make. Only a hint for the storage: what a file really is, the worker finds out. */
export const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'] as const;
export type VideoType = (typeof VIDEO_TYPES)[number];

export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
export const MAX_VIDEO_SECONDS = 60;
/** Cameras add a few hundredths to a minute, and nobody can trim those off. */
export const isTooLong = (seconds: number): boolean => seconds >= MAX_VIDEO_SECONDS + 1;
/** Of what is said in it, as text. A minute of fast speech is about 1,200 characters. */
export const MAX_VIDEO_WORDS = 2_000;

/** Why a video was refused. `failed` is our fault, and the same file may work another time. `too_slow` would take as long again. */
export const VIDEO_PROBLEMS = [
  'missing',
  'not_a_video',
  'too_long',
  'too_large',
  'too_slow',
  'failed',
] as const;
export type VideoProblem = (typeof VIDEO_PROBLEMS)[number];

/** How long the link is good that a performer gets. */
export const GREETING_DAYS = 7;
/** Links and greetings of one event together. */
export const MAX_GREETINGS = 20;

/** Of a greeting: its link is out, its video is being prepared, the organizer has to say yes, and buyers see it. `refused`: its link is used up, and nothing came of it. */
export const GREETING_STATES = ['asked', 'preparing', 'arrived', 'shown', 'refused'] as const;
export type GreetingState = (typeof GREETING_STATES)[number];
