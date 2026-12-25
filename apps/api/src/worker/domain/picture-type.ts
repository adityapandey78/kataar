import { PICTURE_TYPE, type PictureType } from '@kataar/shared';

const starts = (bytes: Uint8Array, expected: number[], at = 0) =>
  expected.every((byte, index) => bytes[at + index] === byte);
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];

/** What a file is by its first bytes, whatever its name and its sender say. Null: none of ours. */
export const pictureTypeOf = (bytes: Uint8Array): PictureType | null => {
  if (starts(bytes, [0xff, 0xd8, 0xff])) {
    return PICTURE_TYPE.JPEG;
  }
  if (starts(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return PICTURE_TYPE.PNG;
  }
  return starts(bytes, RIFF) && starts(bytes, WEBP, 8) ? PICTURE_TYPE.WEBP : null;
};
