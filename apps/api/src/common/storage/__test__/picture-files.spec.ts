import { describe, expect, it } from 'vitest';
import { PICTURE_FILES, pictureSizes } from '@/common/storage/picture-files.js';

describe('the files of a picture', () => {
  it.each([
    [
      3_000,
      [
        ['320.webp', 320],
        ['640.webp', 640],
        ['1280.webp', 1_280],
      ],
    ],
    [
      1_000,
      [
        ['320.webp', 320],
        ['640.webp', 640],
        ['1280.webp', 1_000],
      ],
    ],
    [
      640,
      [
        ['320.webp', 320],
        ['640.webp', 640],
      ],
    ],
    [200, [['320.webp', 200]]],
  ])('are never wider than itself: %i', (own, sizes) => {
    expect(pictureSizes(own).map(({ file, width }) => [file, width])).toEqual(sizes);
    expect(PICTURE_FILES).toEqual(expect.arrayContaining(sizes.map(([file]) => file)));
  });
});
