import { describe, expect, it } from 'vitest';
import { containerOf, judgeVideo } from '@/worker/domain/video-file.js';
import type { Probe } from '@/worker/types/domain.js';

const bytes = (...parts: (string | number[])[]) =>
  Buffer.concat(parts.map((part) => Buffer.from(part as string)));
const picture = { index: 0, codec_type: 'video', codec_name: 'h264', width: 1_920, height: 1_080 };
const sound = { index: 1, codec_type: 'audio', codec_name: 'aac' };
const probe = (streams: Probe['streams'], duration: string | undefined = '42.5'): Probe => ({
  streams,
  format: { duration },
});

describe('what a video is by its first bytes', () => {
  it('knows the two families of files we take', () => {
    expect(containerOf(bytes([0, 0, 0, 0x18], 'ftypmp42'))).toBe('mov');
    expect(containerOf(bytes([0, 0, 0, 0x08], 'wide'))).toBe('mov');
    expect(containerOf(bytes([0x1a, 0x45, 0xdf, 0xa3, 0x01]))).toBe('matroska');
  });

  it('takes nothing that only names other files or addresses', () => {
    const others = [
      '#EXTM3U\n#EXTINF:1,\nhttp://127.0.0.1/a.ts',
      "ffconcat version 1.0\nfile 'http://127.0.0.1/a'",
      '<?xml version="1.0"?><MPD/>',
      'RIFF....AVI ',
      'ftypmp42',
      '',
    ];
    expect(others.map((text) => containerOf(bytes(text)))).toEqual(others.map(() => null));
  });
});

describe('whether we take a video, by what ffprobe says of it', () => {
  it('takes one with one picture track, with sound or without', () => {
    expect(judgeVideo(probe([picture, sound]))).toEqual({
      problem: null,
      picture: 0,
      sound: 1,
      light: null,
    });
    expect(judgeVideo(probe([picture]))).toEqual({
      problem: null,
      picture: 0,
      sound: null,
      light: null,
    });
  });

  it('passes over the cover picture and the tracks a phone adds, and takes the first sound it can read', () => {
    const cover = { ...picture, index: 3, codec_name: 'mjpeg', disposition: { attached_pic: 1 } };
    const spatial = { index: 1, codec_type: 'audio', codec_name: 'apac' };
    expect(
      judgeVideo(
        probe([picture, spatial, { ...sound, index: 2 }, cover, { index: 4, codec_type: 'data' }]),
      ),
    ).toEqual({ problem: null, picture: 0, sound: 2, light: null });
  });

  it('refuses one without a picture, with two, or in a format we do not open', () => {
    const wrong: Probe['streams'][] = [
      [sound],
      [],
      undefined,
      [picture, { ...picture, index: 2 }],
      [{ ...picture, codec_name: 'prores' }],
      [{ ...picture, width: 2 }],
      [{ ...picture, codec_name: undefined }],
    ];
    for (const streams of wrong) {
      expect(judgeVideo(probe(streams))).toEqual({ problem: 'not_a_video' });
    }
  });

  it('does not make a silent video of one whose sound it cannot read', () => {
    expect(judgeVideo(probe([picture, { ...sound, codec_name: 'apac' }]))).toEqual({
      problem: 'not_a_video',
    });
  });

  it('takes a minute, with the part of a second that phones add, and not 61 seconds', () => {
    expect(judgeVideo(probe([picture], '60.9')).problem).toBeNull();
    expect(judgeVideo(probe([picture], '61.0'))).toEqual({ problem: 'too_long' });
    // A browser that records says nothing: then what we made of it decides
    expect(judgeVideo(probe([picture], undefined)).problem).toBeNull();
    expect(judgeVideo(probe([picture], 'N/A')).problem).toBeNull();
  });

  it('takes 4K either way up, and nothing larger', () => {
    const sized = (width: number, height: number) =>
      judgeVideo(probe([{ ...picture, width, height }])).problem;
    expect([sized(3_840, 2_160), sized(2_160, 3_840), sized(4_096, 2_160)]).toEqual([
      null,
      null,
      null,
    ]);
    expect([sized(8_192, 64), sized(3_840, 3_840), sized(16_000, 16_000)]).toEqual([
      'too_large',
      'too_large',
      'too_large',
    ]);
  });

  it('takes no more pictures than a minute of 4K has at 30 a second, or one file keeps the worker busy for an hour', () => {
    const many = (
      width: number,
      height: number,
      more: Partial<NonNullable<Probe['streams']>[number]>,
      seconds?: string,
    ) => judgeVideo(probe([{ ...picture, width, height, ...more }], seconds)).problem;
    expect([
      many(4_096, 2_160, { nb_frames: '1830' }, '60.9'),
      many(3_840, 2_160, { nb_frames: '1800' }, '30'),
      many(1_920, 1_080, { nb_frames: '7200' }, '60'),
    ]).toEqual([null, null, null]);
    expect([
      many(4_096, 2_160, { nb_frames: '1831' }, '60'),
      many(3_840, 2_160, { nb_frames: '14400' }, '60'),
      many(320, 180, { nb_frames: '900000' }, '60'),
    ]).toEqual(['too_large', 'too_large', 'too_large']);
    // WebM says how many a second, and not how many in all
    expect(many(3_840, 2_160, { avg_frame_rate: '240/1' }, '60')).toBe('too_large');
    expect(many(3_840, 2_160, { nb_frames: 'N/A', avg_frame_rate: '30000/1001' }, '60')).toBeNull();
    // Without either, the time it takes ends it
    expect([
      many(3_840, 2_160, {}, '60'),
      many(3_840, 2_160, { avg_frame_rate: '0/0' }, '60'),
      many(3_840, 2_160, { avg_frame_rate: '240/1' }, 'N/A'),
    ]).toEqual([null, null, null]);
  });

  it('knows a video with more light than a screen usually shows', () => {
    expect(
      judgeVideo(probe([{ ...picture, codec_name: 'hevc', color_transfer: 'arib-std-b67' }])),
    ).toMatchObject({ light: 'arib-std-b67' });
    expect(judgeVideo(probe([{ ...picture, color_transfer: 'bt709' }]))).toMatchObject({
      light: null,
    });
  });
});
