import { valuesOf } from '../helpers/values-of.ts';
import type { ValueOf } from '../types/helpers.ts';

/** What somebody can send us. */
export const MEDIA_KIND = { PICTURE: 'picture', VIDEO: 'video' } as const;
export type MediaKind = ValueOf<typeof MEDIA_KIND>;
export const MEDIA_KINDS = valuesOf(MEDIA_KIND);

/** What browsers show and we can draw anew. Not SVG: it can carry programs. */
export const PICTURE_TYPE = { JPEG: 'image/jpeg', PNG: 'image/png', WEBP: 'image/webp' } as const;
export type PictureType = ValueOf<typeof PICTURE_TYPE>;
export const PICTURE_TYPES = valuesOf(PICTURE_TYPE);

export const MAX_PICTURE_BYTES = 10 * 1024 * 1024;

/** How long the address to send a file to is good for. A video takes a while over a phone, and longer when it has to be sent again. */
export const UPLOAD_SECONDS: Readonly<Record<MediaKind, number>> = {
  [MEDIA_KIND.PICTURE]: 600,
  [MEDIA_KIND.VIDEO]: 3_600,
};

/** `waiting` for the file, then `checking` it. `removed` is on its way out and is shown to nobody. */
export const MEDIA_FILE_STATUS = {
  WAITING: 'waiting',
  CHECKING: 'checking',
  READY: 'ready',
  REFUSED: 'refused',
  REMOVED: 'removed',
} as const;
export type MediaFileStatus = ValueOf<typeof MEDIA_FILE_STATUS>;
export const MEDIA_FILE_STATUSES = valuesOf(MEDIA_FILE_STATUS);

/** Why a file was refused. `failed` is our fault, and the same file may work another time. */
export const PICTURE_PROBLEM = {
  MISSING: 'missing',
  NOT_A_PICTURE: 'not_a_picture',
  TOO_MANY_PIXELS: 'too_many_pixels',
  FAILED: 'failed',
} as const;
export type PictureProblem = ValueOf<typeof PICTURE_PROBLEM>;
export const PICTURE_PROBLEMS = valuesOf(PICTURE_PROBLEM);
