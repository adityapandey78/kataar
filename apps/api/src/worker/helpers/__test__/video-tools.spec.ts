import { writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isKnownFfmpeg, toolPaths } from '@/worker/helpers/video-tools.js';

describe('the programs that videos are made with', () => {
  it('are taken as they were set, and looked for on the machine in production', () => {
    expect(toolPaths({ NODE_ENV: 'production' })).toEqual({ ffmpeg: 'ffmpeg', ffprobe: 'ffprobe' });
    expect(
      toolPaths({ NODE_ENV: 'test', FFMPEG_PATH: '/opt/ffmpeg', FFPROBE_PATH: '/opt/ffprobe' }),
    ).toEqual({ ffmpeg: '/opt/ffmpeg', ffprobe: '/opt/ffprobe' });
  });

  it('are never the downloaded one before its fingerprint was compared', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'kataar-tools-'));
    try {
      const replaced = join(folder, 'ffmpeg');
      writeFileSync(replaced, '#!/bin/sh\necho something else');
      expect([
        isKnownFfmpeg(replaced, 'darwin-arm64'),
        isKnownFfmpeg(replaced, 'linux-x64'),
      ]).toEqual([false, false]);
      // Not downloaded, or for a machine whose fingerprint nobody wrote down
      expect([
        isKnownFfmpeg(join(folder, 'none'), 'linux-x64'),
        isKnownFfmpeg(replaced, 'win32-x64'),
      ]).toEqual([false, false]);
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });
});
