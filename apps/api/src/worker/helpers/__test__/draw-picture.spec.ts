import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { drawPicture } from '@/worker/helpers/draw-picture.js';
import type { Drawn } from '@/worker/types/helpers.js';

const blank = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#0f7f8c' } });
const drawn = (result: Drawn) => {
  if (result.problem !== null) {
    throw new Error(result.problem);
  }
  return result;
};

describe('drawing a picture anew', () => {
  it('keeps it whole, in every width and as a preview for shared links', async () => {
    const { width, height, files } = drawn(
      await drawPicture(await blank(2_000, 2_500).png().toBuffer()),
    );
    expect([width, height]).toEqual([2_000, 2_500]);
    const sizes = await Promise.all(
      files.map(async ({ name, body }) => {
        const made = await sharp(body).metadata();
        return [name, made.format, made.width, made.height];
      }),
    );
    expect(sizes).toEqual([
      ['320.webp', 'webp', 320, 400],
      ['640.webp', 'webp', 640, 800],
      ['1280.webp', 'webp', 1_280, 1_600],
      ['share.jpg', 'jpeg', 1_200, 630],
    ]);
  });

  it('shows the whole of it in the preview, from its first edge to its last', async () => {
    const flag = await blank(800, 1_000)
      .composite([
        {
          input: await sharp({
            create: { width: 800, height: 500, channels: 3, background: '#f00' },
          })
            .png()
            .toBuffer(),
          gravity: 'south',
        },
      ])
      .png()
      .toBuffer();
    const { files } = drawn(await drawPicture(flag));
    const { data, info } = await sharp(files.at(-1)!.body)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const middle = (y: number) =>
      [
        ...data.subarray(
          (y * info.width + 600) * info.channels,
          (y * info.width + 600) * info.channels + 3,
        ),
      ].map((value) => Math.round(value / 64));
    expect([middle(4), middle(625)]).toEqual([
      [0, 2, 2],
      [4, 0, 0],
    ]);
  });

  it('does not blow up a small one', async () => {
    expect(
      drawn(await drawPicture(await blank(200, 300).webp().toBuffer())).files.map(
        ({ name }) => name,
      ),
    ).toEqual(['320.webp', 'share.jpg']);
  });

  it('turns a photo upright, and forgets where it was taken', async () => {
    const photo = await blank(400, 200)
      .withExif({ IFD0: { Artist: 'Somebody' }, IFD3: { GPSLatitudeRef: 'N' } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    expect((await sharp(photo).metadata()).exif).toBeDefined();
    const { width, height, files } = drawn(await drawPicture(photo));
    expect([width, height]).toEqual([200, 400]);
    expect(await sharp(files[0]!.body).metadata()).toMatchObject({ width: 200, height: 400 });
    for (const { body } of files) {
      expect((await sharp(body).metadata()).exif).toBeUndefined();
    }
  });

  it('refuses what is no picture, whatever it is called', async () => {
    const png = await blank(300, 300).png().toBuffer();
    expect(await drawPicture(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toEqual({
      problem: 'not_a_picture',
    });
    expect(await drawPicture(png.subarray(0, 20))).toEqual({ problem: 'not_a_picture' });
    expect(await drawPicture(png.subarray(0, png.length - 60))).toEqual({
      problem: 'not_a_picture',
    });
  });

  it('refuses a small file that unfolds to more than we can hold, without unfolding it', async () => {
    const bomb = await blank(9_000, 5_000).png({ compressionLevel: 9 }).toBuffer();
    expect(bomb.length).toBeLessThan(1_000_000);
    expect(await drawPicture(bomb)).toEqual({ problem: 'too_many_pixels' });
  });

  it('refuses one that is longer than our own files can be', async () => {
    expect(
      await drawPicture(await blank(1_300, 20_000).png({ compressionLevel: 9 }).toBuffer()),
    ).toEqual({ problem: 'too_many_pixels' });
  });
});
