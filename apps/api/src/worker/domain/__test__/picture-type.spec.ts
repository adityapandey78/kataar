import { describe, expect, it } from 'vitest';
import { pictureTypeOf } from '@/worker/domain/picture-type.js';

const text = (words: string) => new TextEncoder().encode(words);

describe('what a file is', () => {
  it.each([
    ['image/jpeg', new Uint8Array([0xff, 0xd8, 0xff, 0xe0])],
    ['image/png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])],
    ['image/webp', text('RIFF\0\0\0\0WEBPVP8 ')],
  ])('is %s by its first bytes', (type, bytes) => expect(pictureTypeOf(bytes)).toBe(type));

  it.each([
    [
      'a drawing with programs in it',
      text('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'),
    ],
    ['a sound in the same wrapping as WebP', text('RIFF\0\0\0\0WAVEfmt ')],
    ['a GIF', text('GIF89a')],
    ['the beginning of a PNG', new Uint8Array([0x89, 0x50])],
    ['nothing', new Uint8Array()],
  ])('is no picture of ours when it is %s', (_what, bytes) =>
    expect(pictureTypeOf(bytes)).toBeNull(),
  );
});
