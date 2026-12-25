/** A card on a phone, a card on a sharp screen, and the poster of a page. */
const WIDTHS = [320, 640, 1_280];

export const SHARE_FILE = 'share.jpg';

/** Every file a picture can have. */
export const PICTURE_FILES = [...WIDTHS.map((width) => `${width}.webp`), SHARE_FILE];

/** The files a picture is kept in, by its own width: never wider than it is, or it would be blurred for nothing. */
export const pictureSizes = (own: number): { file: string; width: number }[] =>
  WIDTHS.filter((_, index) => own > (WIDTHS[index - 1] ?? 0)).map((width) => ({
    file: `${width}.webp`,
    width: Math.min(width, own),
  }));
