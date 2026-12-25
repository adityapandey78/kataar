import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeVideo } from '@/worker/helpers/make-video.js';
import { toolPaths, whatIsMissing } from '@/worker/helpers/video-tools.js';
import type { MadeVideo } from '@/worker/types/helpers.js';
import { makeClip, makeSound, pointingTo } from '@test/clips.js';

const tools = toolPaths({ NODE_ENV: 'test' });
const forever = new AbortController().signal;
const run = promisify(execFile);

describe('making a video anew', () => {
  let folder: string;
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'kataar-video-'));
  });
  afterEach(() => rm(folder, { recursive: true, force: true }));

  const make = async (
    file: Uint8Array,
    options: { signal?: AbortSignal; memoryMb?: number } = {},
  ): Promise<MadeVideo> => {
    await writeFile(join(folder, 'sent'), file);
    return makeVideo(join(folder, 'sent'), folder, { tools, signal: forever, ...options });
  };
  const made = async (file: Uint8Array) => {
    const video = await make(file);
    if (video.problem !== null) {
      throw new Error(video.problem);
    }
    return video;
  };
  /** What is in our own file, read by ffprobe. */
  const inside = async ({ video }: { video: Buffer }) => {
    await writeFile(join(folder, 'look.mp4'), video);
    const { stdout } = await run(tools.ffprobe, [
      '-v',
      'error',
      '-show_streams',
      '-show_format',
      '-of',
      'json',
      join(folder, 'look.mp4'),
    ]);
    const { streams, format } = JSON.parse(stdout) as {
      streams: Record<string, string | number>[];
      format: { tags: Record<string, string> };
    };
    return { streams, tags: format.tags };
  };

  it('is MP4 with H.264 and AAC that begins to play before all of it is there, and has a picture', async () => {
    const video = await made(await makeClip({ name: 'clip.webm', size: '640x360' }));
    expect([video.width, video.height, video.seconds]).toEqual([640, 360, 2]);
    const { streams } = await inside(video);
    expect(streams.map(({ codec_name, pix_fmt }) => [codec_name, pix_fmt])).toEqual([
      ['h264', 'yuv420p'],
      ['aac', undefined],
    ]);
    expect(video.video.indexOf('moov')).toBeLessThan(video.video.indexOf('mdat'));
    expect(await sharp(video.still).metadata()).toMatchObject({
      format: 'webp',
      width: 640,
      height: 360,
    });
  });

  it('fits into 720p either way up, and is never blown up', async () => {
    const size = async (from: string) => {
      const { width, height } = await made(
        await makeClip({ size: from, seconds: 1, rate: 2, sound: false }),
      );
      return `${width}x${height}`;
    };
    expect([
      await size('1920x1080'),
      await size('1080x1920'),
      await size('640x640'),
      await size('500x130'),
    ]).toEqual(['1280x720', '720x1280', '640x640', '500x130']);
  });

  it('stands upright when the phone was held upright', async () => {
    await writeFile(join(folder, 'flat.mp4'), await makeClip());
    await run(tools.ffmpeg, [
      '-v',
      'error',
      '-display_rotation',
      '90',
      '-i',
      join(folder, 'flat.mp4'),
      '-c',
      'copy',
      join(folder, 'turned.mp4'),
    ]);
    const { width, height } = await made(await readFile(join(folder, 'turned.mp4')));
    expect([width, height]).toEqual([180, 320]);
  });

  it('forgets where it was filmed, by whom and with what', async () => {
    const secrets = [
      '-metadata',
      'location=+12.9716+077.5946/',
      '-metadata',
      'artist=Somebody',
      '-metadata',
      'com.apple.quicktime.model=Phone',
      '-movflags',
      'use_metadata_tags',
    ];
    const clip = await makeClip({ name: 'clip.mov', more: secrets });
    expect(clip.includes('+12.9716')).toBe(true);
    const video = await made(clip);
    expect(['+12.9716', 'Somebody', 'Phone'].map((secret) => video.video.includes(secret))).toEqual(
      [false, false, false],
    );
  });

  it('needs no sound', async () => {
    const { streams } = await inside(await made(await makeClip({ sound: false })));
    expect(streams.map(({ codec_type }) => codec_type)).toEqual(['video']);
  });

  it('brings the light of a phone down to that of an ordinary screen', async () => {
    const hlg = [
      '-c:v',
      'libx265',
      '-x265-params',
      'log-level=none',
      '-pix_fmt',
      'yuv420p10le',
      '-color_primaries',
      'bt2020',
      '-color_trc',
      'arib-std-b67',
      '-colorspace',
      'bt2020nc',
    ];
    const { streams } = await inside(await made(await makeClip({ name: 'clip.mov', more: hlg })));
    expect(streams[0]).toMatchObject({
      codec_name: 'h264',
      pix_fmt: 'yuv420p',
      color_transfer: 'bt709',
      color_space: 'bt709',
      color_primaries: 'bt709',
    });
  });

  it('refuses what is no video, whatever it is called', async () => {
    const picture = await sharp({
      create: { width: 300, height: 300, channels: 3, background: '#0f7f8c' },
    })
      .png()
      .toBuffer();
    const clip = await makeClip();
    // Its table of contents stands at the end
    const cutOff = clip.subarray(0, clip.length - 2_000);
    for (const file of [
      picture,
      Buffer.from('MZ and a program'),
      Buffer.alloc(0),
      await makeSound(),
      cutOff,
    ]) {
      expect(await make(file)).toEqual({ problem: 'not_a_video' });
    }
  });

  it('refuses 61 seconds, and takes 60', async () => {
    const lasting = (seconds: number) =>
      makeClip({ seconds, rate: 2, size: '128x72', sound: false });
    expect(await make(await lasting(61))).toEqual({ problem: 'too_long' });
    expect(await made(await lasting(60))).toMatchObject({ seconds: 60 });
  });

  it('measures one that does not say how long it is, as browsers record them', async () => {
    const recorded = (seconds: number) =>
      makeClip({
        name: 'clip.webm',
        seconds,
        rate: 2,
        size: '128x72',
        sound: false,
        more: ['-live', '1'],
      });
    expect(await made(await recorded(3))).toMatchObject({ seconds: 3 });
    expect(await make(await recorded(70))).toEqual({ problem: 'too_long' });
  });

  it('refuses a small file with a huge canvas, before any of it is unpacked', async () => {
    const huge = await makeClip({ size: '8000x8000', seconds: 1, rate: 1, sound: false });
    expect(huge.length).toBeLessThan(5_000_000);
    expect(await make(huge)).toEqual({ problem: 'too_large' });
  });

  it('refuses more dots than a minute of 4K has, before any of them is drawn', async () => {
    // One second of 40 pictures, again and again: 2,000 in all, and few bytes
    await writeFile(
      join(folder, 'second.mp4'),
      await makeClip({ size: '4096x2160', seconds: 1, rate: 40, sound: false }),
    );
    await run(tools.ffmpeg, [
      '-v',
      'error',
      '-stream_loop',
      '49',
      '-i',
      join(folder, 'second.mp4'),
      '-c',
      'copy',
      join(folder, 'many.mp4'),
    ]);
    expect(await make(await readFile(join(folder, 'many.mp4')))).toEqual({ problem: 'too_large' });
    expect(existsSync(join(folder, 'made.mp4'))).toBe(false);
  });

  it('shows no more than 30 pictures a second, however many a phone took', async () => {
    const { streams } = await inside(await made(await makeClip({ rate: 60, sound: false })));
    expect(streams[0]).toMatchObject({ avg_frame_rate: '30/1' });
  });

  it('gives up when it takes more memory than it may, and stops when it is told to', async () => {
    const clip = await makeClip({ size: '1920x1080', seconds: 20, rate: 30 });
    expect(await make(clip, { memoryMb: 30 })).toEqual({ problem: 'failed' });
    await expect(make(clip, { signal: AbortSignal.timeout(300) })).rejects.toMatchObject({
      name: 'TimeoutError',
    });
  });

  it('says that a program is missing, and does not blame the file for it', async () => {
    await writeFile(join(folder, 'sent'), await makeClip());
    const without = (missing: Partial<typeof tools>) =>
      makeVideo(join(folder, 'sent'), folder, { tools: { ...tools, ...missing }, signal: forever });
    await expect(without({ ffmpeg: '/nowhere/ffmpeg' })).rejects.toThrow('/nowhere/ffmpeg');
    await expect(without({ ffprobe: '/nowhere/ffprobe' })).rejects.toThrow('/nowhere/ffprobe');
  });

  describe('with a file that only names others', () => {
    let asked = 0;
    const server = createServer((_, answer) => {
      asked += 1;
      answer.end();
    });
    afterAll(() => server.close());

    it('fetches nothing, however it is dressed up', async () => {
      await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
      const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/a.ts`;
      const playlists = [
        `#EXTM3U\n#EXTINF:1,\n${address}\n#EXT-X-ENDLIST\n`,
        `ffconcat version 1.0\nfile '${address}'\n`,
        `<?xml version="1.0"?><MPD><BaseURL>${address}</BaseURL></MPD>`,
      ];
      const dressed = playlists.map((text) =>
        Buffer.concat([
          Buffer.from([0, 0, 0, 0x10]),
          Buffer.from('ftypmp42\0\0\0\0'),
          Buffer.from(text),
        ]),
      );
      for (const file of [...playlists.map((text) => Buffer.from(text)), ...dressed]) {
        expect(await make(file)).toEqual({ problem: 'not_a_video' });
      }
      expect(asked).toBe(0);
    });

    it('opens no other file of this machine that a track points to', async () => {
      const clip = await makeClip({ name: 'clip.mov', sound: false });
      const secret = join(folder, 'secret.mov');
      await writeFile(secret, clip);
      const pointing = pointingTo(secret, clip);
      await writeFile(join(folder, 'pointing.mov'), pointing);
      // It is a good file for a program that follows it
      await run(tools.ffmpeg, [
        '-v',
        'error',
        '-enable_drefs',
        '1',
        '-use_absolute_path',
        '1',
        '-i',
        join(folder, 'pointing.mov'),
        '-frames:v',
        '1',
        join(folder, 'followed.png'),
      ]);
      expect(existsSync(join(folder, 'followed.png'))).toBe(true);
      expect(await make(pointing)).toEqual({ problem: 'not_a_video' });
    });
  });
});

describe('the programs that videos are made with', () => {
  it('are there on every machine this is developed on', async () => {
    expect(await whatIsMissing(tools, forever)).toBeNull();
  });

  it('say what is missing instead of failing with the first video', async () => {
    expect(
      await whatIsMissing({ ffmpeg: tools.ffmpeg, ffprobe: '/nowhere/ffprobe' }, forever),
    ).toContain('/nowhere/ffprobe');
    expect(
      await whatIsMissing({ ffmpeg: '/usr/bin/true', ffprobe: tools.ffprobe }, forever),
    ).toContain('libx264');
  });
});
