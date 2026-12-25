/** What browsers show and we can draw anew. Not SVG: it can carry programs. */
export const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type PictureType = (typeof PICTURE_TYPES)[number];

export const MAX_PICTURE_BYTES = 10 * 1024 * 1024;

/** `waiting` for the file, then `checking` it. `removed` is on its way out and is shown to nobody. */
export const MEDIA_FILE_STATUSES = ['waiting', 'checking', 'ready', 'refused', 'removed'] as const;
export type MediaFileStatus = (typeof MEDIA_FILE_STATUSES)[number];

/** Why a file was refused. `failed` is our fault, and the same file may work another time. */
export const PICTURE_PROBLEMS = ['missing', 'not_a_picture', 'too_many_pixels', 'failed'] as const;
export type PictureProblem = (typeof PICTURE_PROBLEMS)[number];
