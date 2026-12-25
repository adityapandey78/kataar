import { describe, expect, it, vi } from 'vitest';
import { MAX_VIDEO_BYTES, VIDEO_PROBLEMS } from '@kataar/shared';
import { clockOf, refusedVideo, videoProblem } from '@/common/helpers/video-file';

const file = (type: string, size: number) => ({ type, size }) as File;
const lasts = (seconds: number | null) => () => Promise.resolve(seconds);

describe('videoProblem', () => {
  it.each([
    ['an MP4', 'video/mp4', 1],
    ['a MOV, as an iPhone names it', 'video/quicktime', MAX_VIDEO_BYTES],
    ['a WebM', 'video/webm', 1],
  ])('takes %s', async (_what, type, size) => {
    expect(await videoProblem(file(type, size), lasts(60.5))).toBeNull();
  });

  it.each([
    ['a picture', 'image/png', 1],
    ['a file without a type', '', 1],
    ['an empty file', 'video/mp4', 0],
  ])('refuses %s', async (_what, type, size) => {
    expect(await videoProblem(file(type, size), lasts(1))).toContain('not a video');
  });

  it('refuses one that is too large at once, without looking into it', () => {
    const look = vi.fn<() => Promise<number>>();
    expect(videoProblem(file('video/mp4', MAX_VIDEO_BYTES + 1), look)).toContain('200 MB');
    expect(look).not.toHaveBeenCalled();
  });

  it('refuses one that is too long before it is sent, and leaves what it cannot read to the worker', async () => {
    expect(await videoProblem(file('video/mp4', 1), lasts(61))).toContain('longer than 60 seconds');
    expect(await videoProblem(file('video/mp4', 1), lasts(null))).toBeNull();
  });
});

describe('refusedVideo', () => {
  it('says how to save one that is too much to open', () => {
    for (const problem of ['too_large', 'too_slow'] as const) {
      expect(refusedVideo(problem)).toContain('Save it in 1080p with 30 pictures a second');
    }
  });

  it.each([...VIDEO_PROBLEMS, null])('says what to do next: %s', (problem) => {
    expect(refusedVideo(problem)).toMatch(/Send an MP4|choose it again|Choose it again/);
  });
});

describe('clockOf', () => {
  it.each([
    [0, '0:00'],
    [7.9, '0:07'],
    [42, '0:42'],
    [60, '1:00'],
  ])('writes %s seconds as %s', (seconds, words) => {
    expect(clockOf(seconds)).toBe(words);
  });
});
