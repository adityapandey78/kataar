import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Logger } from '@nestjs/common';
import { MINUTE_MS } from '@kataar/shared';
import { ENVIRONMENT } from '@/common/constants/environment.js';
import type { Env } from '@/config/env.js';
import { runProgram } from '@/worker/helpers/run-program.js';
import type { VideoTools } from '@/worker/types/helpers.js';

/** Once, when the worker starts, which can be a busy moment. */
const CHECK_MS = MINUTE_MS;

/** The programs as they were set, or as the machine finds them. On a laptop without them, those of two packages that only development installs. */
export const toolPaths = ({
  NODE_ENV,
  FFMPEG_PATH,
  FFPROBE_PATH,
}: Pick<Env, 'NODE_ENV' | 'FFMPEG_PATH' | 'FFPROBE_PATH'>): VideoTools => {
  const isDevelopment = NODE_ENV !== ENVIRONMENT.PRODUCTION;
  // This one has its program inside the package, so the lockfile covers it
  const packagedProbe = isDevelopment ? pathIn('@ffprobe-installer/ffprobe') : null;
  return {
    ffmpeg: FFMPEG_PATH ?? (isDevelopment ? packagedFfmpeg() : null) ?? 'ffmpeg',
    ffprobe: FFPROBE_PATH ?? packagedProbe ?? 'ffprobe',
  };
};

/**
 * SHA-256 of ffmpeg 6.0 as `ffmpeg-static` 5.3.0 fetched it on 25 December 2026 (its release b6.1.1). Its package downloads the program when it is
 * installed and compares it with nothing, so we do before it runs for the first time. After an update: `shasum -a 256` of the new one.
 */
const FFMPEG: Readonly<Record<string, string>> = {
  'darwin-arm64': 'a90e3db6a3fd35f6074b013f948b1aa45b31c6375489d39e572bea3f18336584',
  'linux-x64': 'e7e7fb30477f717e6f55f9180a70386c62677ef8a4d4d1a5d948f4098aa3eb99',
};

const packagedFfmpeg = (): string | null => {
  const path = pathIn('ffmpeg-static');
  if (path === null || isKnownFfmpeg(path)) {
    return path;
  }
  new Logger('VideoTools').warn(
    'The ffmpeg of the package ffmpeg-static is not the one we know, so the ffmpeg of this machine is used, if it has one.',
  );
  return null;
};

/** False also for a machine that nobody of us has, and when the download is not there. */
export const isKnownFfmpeg = (
  path: string,
  machine = `${process.platform}-${process.arch}`,
): boolean => {
  try {
    return createHash('sha256').update(readFileSync(path)).digest('hex') === FFMPEG[machine];
  } catch {
    return false;
  }
};

const pathIn = (name: string): string | null => {
  try {
    const found: string | { path: string } = createRequire(import.meta.url)(name);
    return typeof found === 'string' ? found : found.path;
  } catch {
    return null;
  }
};

/** Why no video can be made with them, or null when all is there. Some builds of ffmpeg leave out what we need. */
export const whatIsMissing = async (
  { ffmpeg, ffprobe }: VideoTools,
  signal: AbortSignal,
): Promise<string | null> => {
  const limits = {
    signal: AbortSignal.any([signal, AbortSignal.timeout(CHECK_MS)]),
    memoryMb: 500,
  };
  try {
    await runProgram(ffprobe, ['-hide_banner', '-version'], limits);
    const said = (
      await Promise.all(
        ['-encoders', '-filters'].map((list) => runProgram(ffmpeg, ['-hide_banner', list], limits)),
      )
    ).join('\n');
    const missing = ['libx264', 'aac', 'zscale', 'tonemap'].filter(
      (part) => !new RegExp(`\\s${part}\\s`).test(said),
    );
    return missing.length > 0 ? `${ffmpeg} was built without ${missing.join(', ')}` : null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
};
