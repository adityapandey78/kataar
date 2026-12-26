import { describe, expect, it } from 'vitest';
import { MAX_PICTURE_BYTES, PICTURE_PROBLEMS } from '@kataar/shared';
import { pictureFileError, refusedPictureText } from '@/modules/shows/helpers/picture-file';

describe('a file somebody chose as a poster', () => {
  it.each([
    ['image/jpeg', 1_000, null],
    ['image/webp', MAX_PICTURE_BYTES, null],
    ['image/png', MAX_PICTURE_BYTES + 1, 'This file is larger than 10 MB.'],
    ['image/heic', 1_000, 'This file is not a picture we can use. Send a JPEG, PNG or WebP.'],
    ['image/svg+xml', 1_000, 'This file is not a picture we can use. Send a JPEG, PNG or WebP.'],
    ['image/png', 0, 'This file is not a picture we can use. Send a JPEG, PNG or WebP.'],
  ])('is looked at before it is sent: %s of %i bytes', (type, size, problem) => {
    expect(pictureFileError({ type, size })).toBe(problem);
  });

  it('has a sentence for each reason to refuse it, and each says what to do', () => {
    for (const problem of PICTURE_PROBLEMS) {
      expect(refusedPictureText(problem)).toMatch(/Send a|again\.$/);
    }
  });
});
