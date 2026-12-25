import { open, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { isTooLong, MAX_VIDEO_SECONDS, VIDEO_PROBLEM, type VideoProblem } from '@kataar/shared';
import { MAX_VIDEO_PIXELS } from '@/common/constants/media.js';
import { PROGRAM_FAILURE, STREAM_KIND, type VideoContainer } from '@/worker/constants/worker.js';
import {
  containerOf,
  DECODERS,
  type HdrTransfer,
  judgeVideo,
  type Probe,
} from '@/worker/domain/video-file.js';
import { ProgramFailed, runProgram } from '@/worker/helpers/run-program.js';
import type { VideoTools } from '@/worker/helpers/video-tools.js';

/** The longer and the shorter side of what we make: 720p, either way up. */
const LONG = 1_280;
const SHORT = 720;
/** 60 seconds at the highest rate below are 20 MB. */
const MAX_MADE_BYTES = 40 * 1024 * 1024;
/** A minute of 4K takes 270. */
const MEMORY_MB = 1_000;
/** Of the processor, on all its cores together. The worker ends it long before, unless the worker itself was killed. */
const MOST_WORK_SECONDS = 3_600;

export type MadeVideo =
  | { problem: VideoProblem }
  | { problem: null; width: number; height: number; seconds: number; video: Buffer; still: Buffer };

interface Options {
  tools: VideoTools;
  /** Ends the work, however far it is. */
  signal: AbortSignal;
  memoryMb?: number;
}

/**
 * Makes a video anew from `source`, a file on this machine, so that nothing of the file itself is ever sent to anybody: no second track, and not the place where it was filmed.
 * MP4 with H.264 and AAC, which every browser plays, and one picture of it. `folder` is where it works, and whoever calls empties it.
 */
export const makeVideo = async (
  source: string,
  folder: string,
  { tools, signal, memoryMb = MEMORY_MB }: Options,
): Promise<MadeVideo> => {
  const limits = { signal, memoryMb };
  const container = containerOf(await firstBytes(source));
  if (!container) {
    return { problem: VIDEO_PROBLEM.NOT_A_VIDEO };
  }
  try {
    const judged = judgeVideo(
      await probe(tools, [...reading(container), '-i', local(source)], limits),
    );
    if (judged.problem !== null) {
      return judged;
    }

    const made = join(folder, 'made.mp4');
    const sound =
      judged.sound === null
        ? []
        : ['-map', `0:${judged.sound}`, '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-ar', '48000'];
    // A frame inside can be larger than the file said at its beginning
    const opening = [
      '-threads',
      '2',
      '-max_pixels',
      String(MAX_VIDEO_PIXELS),
      ...reading(container),
      '-i',
      local(source),
    ];
    await runProgram(
      tools.ffmpeg,
      [
        ...QUIET,
        ...opening,
        '-map',
        `0:${judged.picture}`,
        ...sound,
        ...drawing(judged.light),
        ...WRITING,
        local(made),
      ],
      limits,
    );
    if ((await stat(made)).size >= MAX_MADE_BYTES) {
      return { problem: VIDEO_PROBLEM.FAILED };
    }

    // What it says of itself may be wrong. What we made of it is not
    const { streams = [], format } = await probe(tools, [...ONLY_FILES, '-i', local(made)], limits);
    const [picture] = streams.filter(({ codec_type }) => codec_type === STREAM_KIND.VIDEO);
    const seconds = Number(format?.duration);
    if (!picture?.width || !picture.height || !(seconds >= 1)) {
      return { problem: VIDEO_PROBLEM.NOT_A_VIDEO };
    }
    if (isTooLong(seconds)) {
      return { problem: VIDEO_PROBLEM.TOO_LONG };
    }

    const still = join(folder, 'still.png');
    // The most usual of the first ten seconds, so that it is not the black that many begin with
    await runProgram(
      tools.ffmpeg,
      [
        ...QUIET,
        ...ONLY_FILES,
        '-i',
        local(made),
        '-t',
        '10',
        '-an',
        '-vf',
        'fps=2,thumbnail=n=20',
        '-frames:v',
        '1',
        '-f',
        'image2',
        '-update',
        '1',
        local(still),
      ],
      limits,
    );
    return {
      problem: null,
      width: picture.width,
      height: picture.height,
      seconds: Math.min(Math.round(seconds), MAX_VIDEO_SECONDS),
      video: await readFile(made),
      still: await sharp(still).webp({ quality: 80 }).toBuffer(),
    };
  } catch (error) {
    if (!(error instanceof ProgramFailed)) {
      throw error;
    }
    return {
      problem:
        error.because === PROGRAM_FAILURE.STOPPED
          ? VIDEO_PROBLEM.FAILED
          : VIDEO_PROBLEM.NOT_A_VIDEO,
    };
  }
};

const QUIET = [
  '-hide_banner',
  '-v',
  'error',
  '-nostdin',
  '-y',
  '-timelimit',
  String(MOST_WORK_SECONDS),
];
/** A file of a stranger can name an address or another file, and these programs would open it. */
const ONLY_FILES = ['-protocol_whitelist', 'file'];
const local = (path: string) => `file:${path}`;

/** Says what kind of file it is, or ffmpeg would guess, and it knows kinds that are lists of other files. */
const reading = (container: VideoContainer) => [
  ...ONLY_FILES,
  '-codec_whitelist',
  DECODERS,
  '-f',
  container,
];

const probe = async (
  tools: VideoTools,
  input: string[],
  limits: Parameters<typeof runProgram>[2],
): Promise<Probe> =>
  JSON.parse(
    await runProgram(
      tools.ffprobe,
      [
        '-hide_banner',
        '-v',
        'error',
        ...input,
        '-show_entries',
        'stream=index,codec_type,codec_name,width,height,color_transfer,avg_frame_rate,nb_frames:stream_disposition=attached_pic:format=duration',
        '-of',
        'json',
      ],
      limits,
    ),
  );

/** Fits it into 720p without blowing it up, with square dots and the light of an ordinary screen. */
const drawing = (light: HdrTransfer | null): string[] => {
  const wide = 'gte(iw,ih)';
  const filters = [
    'scale=trunc(iw*sar/2)*2:ih',
    'setsar=1',
    `scale='if(${wide},min(iw,${LONG}),min(iw,${SHORT}))':'if(${wide},min(ih,${SHORT}),min(ih,${LONG}))':force_original_aspect_ratio=decrease:force_divisible_by=2`,
    ...(light
      ? [
          `zscale=tin=${light}:min=2020_ncl:pin=2020:rin=limited:t=linear:npl=100`,
          'format=gbrpf32le',
          'zscale=p=709',
          'tonemap=hable:desat=0',
          'zscale=t=709:m=709:r=limited',
        ]
      : []),
    'format=yuv420p',
  ];
  return ['-vf', filters.join(',')];
};

/** `-t` a little over what is allowed, so that a file which lies about its length shows itself without all of it being drawn. */
const WRITING = [
  [
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-maxrate',
    '2500k',
    '-bufsize',
    '5000k',
    '-profile:v',
    'high',
    '-threads',
    '2',
    '-fpsmax',
    '30',
  ],
  ['-t', String(MAX_VIDEO_SECONDS + 2), '-fs', String(MAX_MADE_BYTES)],
  ['-map_metadata', '-1', '-map_chapters', '-1', '-movflags', '+faststart', '-f', 'mp4'],
].flat();

const firstBytes = async (path: string): Promise<Uint8Array> => {
  const file = await open(path);
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(16), 0, 16, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
};
