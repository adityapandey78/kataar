import {
  MEDIA_FILE_STATUS,
  type MediaFileStatus,
  type PictureProblem,
} from '../constants/media.ts';

/** A picture as we drew it anew, upright and whole. */
export interface Picture {
  id: string;
  width: number;
  height: number;
  /** WebP, the smallest first. */
  sizes: { width: number; url: string }[];
  /** JPEG of 1200 by 630, for the preview of a shared link. */
  shareUrl: string;
}

export interface PictureFile {
  id: string;
  status: Exclude<MediaFileStatus, typeof MEDIA_FILE_STATUS.REMOVED>;
  problem: PictureProblem | null;
  /** Once it is `ready`. */
  picture: Picture | null;
}

export interface NewPicture extends PictureFile {
  /** Send the file there with PUT and these headers. The address takes this one file only, until it runs out. */
  upload: { url: string; headers: Record<string, string>; expiresAt: Date };
}
