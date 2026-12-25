import sharp, { type Sharp } from 'sharp';
import { PICTURE_PROBLEM, type PictureProblem } from '@kataar/shared';
import { MAX_PICTURE_PIXELS, MAX_PICTURE_SIDE } from '@/common/constants/media.js';
import { pictureSizes, SHARE_FILE } from '@/common/storage/picture-files.js';
import { pictureTypeOf } from '@/worker/domain/picture-type.js';
import type { Drawn, DrawnFile } from '@/worker/types/helpers.js';

// It reads many more kinds of files than we take, and each reader is one more way in
sharp.block({ operation: ['VipsForeignLoad'] });
sharp.unblock({ operation: ['VipsForeignLoadJpeg', 'VipsForeignLoadPng', 'VipsForeignLoadWebp'] });
// One picture after another: the worker sends emails too
sharp.concurrency(1);

const SHARE = { width: 1_200, height: 630 };
/** Behind a picture that does not fill the sheet lies the picture itself, out of focus. Blurred this many times smaller and enlarged it looks the same, and takes a hundredth of the time. */
const BACKDROP = { smaller: 10, blur: 4, brightness: 0.55 };
const MAX_DRAW_SECONDS = 30;

/**
 * Draws a picture anew, so that nothing of the file itself is ever sent to anybody: no program, and not the place where a photo was taken.
 * Upright and whole, in every width we keep, and once more on a sheet for the preview of a shared link.
 */
export const drawPicture = async (bytes: Uint8Array): Promise<Drawn> => {
  if (pictureTypeOf(bytes) === null) {
    return { problem: PICTURE_PROBLEM.NOT_A_PICTURE };
  }
  const header = await sharp(bytes, { limitInputPixels: false })
    .metadata()
    .catch(() => null);
  if (!header) {
    return { problem: PICTURE_PROBLEM.NOT_A_PICTURE };
  }
  if (header.width * header.height > MAX_PICTURE_PIXELS) {
    return { problem: PICTURE_PROBLEM.TOO_MANY_PIXELS };
  }

  const { width, height } = header.autoOrient;
  const sizes = pictureSizes(width);
  const widest = Math.max(...sizes.map((size) => size.width));
  if ((height * widest) / width > MAX_PICTURE_SIDE) {
    return { problem: PICTURE_PROBLEM.TOO_MANY_PIXELS };
  }

  // Opened once, in the largest size we keep. Everything else is drawn from that
  const upright = sharp(bytes, { limitInputPixels: MAX_PICTURE_PIXELS, autoOrient: true }).timeout({
    seconds: MAX_DRAW_SECONDS,
  });
  const opened = await upright
    .resize({ width: widest })
    .raw()
    .toBuffer({ resolveWithObject: true })
    .catch((error: unknown) => problemOf(error));
  if (typeof opened === 'string') {
    return { problem: opened };
  }
  const copy = () => sharp(opened.data, { raw: opened.info });

  const files: DrawnFile[] = [];
  for (const size of sizes) {
    files.push({
      name: size.file,
      type: 'image/webp',
      body: await copy().resize({ width: size.width }).webp({ quality: 82 }).toBuffer(),
    });
  }
  files.push({ name: SHARE_FILE, type: 'image/jpeg', body: await drawSharePicture(copy) });
  return { problem: null, width, height, files };
};

/** The whole picture on a sheet of the size that previews of links have, with a blurred copy of itself behind it. */
const drawSharePicture = async (copy: () => Sharp): Promise<Buffer> => {
  const whole = await copy()
    .resize({ ...SHARE, fit: 'inside', withoutEnlargement: true })
    .png()
    .toBuffer();
  const { smaller, blur, brightness } = BACKDROP;
  const backdrop = await copy()
    .resize({ width: SHARE.width / smaller, height: SHARE.height / smaller, fit: 'cover' })
    .blur(blur)
    .modulate({ brightness })
    .flatten({ background: '#000' })
    .png()
    .toBuffer();
  return sharp(backdrop)
    .resize(SHARE)
    .composite([{ input: whole }])
    .jpeg({ quality: 82 })
    .toBuffer();
};

/** Its beginning is right and the rest is not, or it is one that keeps us busy. */
const problemOf = (error: unknown): PictureProblem =>
  error instanceof Error && error.message.startsWith('timeout')
    ? PICTURE_PROBLEM.FAILED
    : PICTURE_PROBLEM.NOT_A_PICTURE;
