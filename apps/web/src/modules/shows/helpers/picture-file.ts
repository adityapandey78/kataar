import {
  MAX_PICTURE_BYTES,
  PICTURE_PROBLEM,
  PICTURE_TYPES,
  type PictureProblem,
} from '@kataar/shared';

const NOT_A_PICTURE = 'This file is not a picture we can use. Send a JPEG, PNG or WebP.';

/** What can be seen from here, before anything is sent. Whether it really is a picture is only known to whoever opens it. */
export const pictureFileError = ({ type, size }: Pick<File, 'type' | 'size'>): string | null => {
  if (size === 0 || !(PICTURE_TYPES as readonly string[]).includes(type)) {
    return NOT_A_PICTURE;
  }
  return size > MAX_PICTURE_BYTES ? 'This file is larger than 10 MB.' : null;
};

export const refusedPictureText = (problem: PictureProblem | null): string => {
  switch (problem) {
    case PICTURE_PROBLEM.NOT_A_PICTURE:
      return NOT_A_PICTURE;
    case PICTURE_PROBLEM.TOO_MANY_PIXELS:
      return 'This picture is too large for us to open. Save it with fewer pixels, 4,000 on the long side is plenty, and choose it again.';
    case PICTURE_PROBLEM.MISSING:
      return 'The picture did not arrive. Choose it again.';
    case PICTURE_PROBLEM.FAILED:
    case null:
      return 'We could not open this picture, and that is our fault. Choose it again.';
  }
};
