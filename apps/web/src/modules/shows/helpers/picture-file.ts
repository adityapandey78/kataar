import { MAX_PICTURE_BYTES, PICTURE_TYPES, type PictureProblem } from '@kataar/shared';

const NOT_A_PICTURE = 'This file is not a picture we can use. Send a JPEG, PNG or WebP.';

/** What can be seen from here, before anything is sent. Whether it really is a picture is only known to whoever opens it. */
export const fileProblem = ({ type, size }: Pick<File, 'type' | 'size'>): string | null => {
  if (size === 0 || !(PICTURE_TYPES as readonly string[]).includes(type)) {
    return NOT_A_PICTURE;
  }
  return size > MAX_PICTURE_BYTES ? 'This file is larger than 10 MB.' : null;
};

export const refusedWords = (problem: PictureProblem | null): string => {
  switch (problem) {
    case 'not_a_picture':
      return NOT_A_PICTURE;
    case 'too_many_pixels':
      return 'This picture is too large for us to open. Save it with fewer pixels, 4,000 on the long side is plenty, and choose it again.';
    case 'missing':
      return 'The picture did not arrive. Choose it again.';
    case 'failed':
    case null:
      return 'We could not open this picture, and that is our fault. Choose it again.';
  }
};
