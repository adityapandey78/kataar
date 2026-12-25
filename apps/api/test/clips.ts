import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { toolPaths } from '@/worker/helpers/video-tools.js';

const run = promisify(execFile);
const { ffmpeg } = toolPaths({ NODE_ENV: 'test' });

interface Clip {
  /** Its ending decides what ffmpeg makes. */
  name?: string;
  seconds?: number;
  size?: string;
  rate?: number;
  sound?: boolean;
  /** Before the output, such as another codec or metadata. */
  more?: string[];
}

/** A tiny video, made by ffmpeg itself, so that none has to lie in the repository. */
export const makeClip = async ({
  name = 'clip.mp4',
  seconds = 2,
  size = '320x180',
  rate = 10,
  sound = true,
  more = [],
}: Clip = {}): Promise<Buffer<ArrayBuffer>> => {
  const folder = await mkdtemp(join(tmpdir(), 'kataar-clip-'));
  try {
    const picture = ['-f', 'lavfi', '-i', `testsrc=size=${size}:rate=${rate}:duration=${seconds}`];
    const tone = sound ? ['-f', 'lavfi', '-i', `sine=frequency=440:duration=${seconds}`] : [];
    const fast = name.endsWith('.webm')
      ? ['-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '16']
      : ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p'];
    await run(ffmpeg, ['-v', 'error', ...picture, ...tone, ...fast, ...more, join(folder, name)]);
    return Buffer.from(await readFile(join(folder, name)));
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
};

/** Only a tone, in the same kind of file. */
export const makeSound = async (): Promise<Buffer<ArrayBuffer>> => {
  const folder = await mkdtemp(join(tmpdir(), 'kataar-clip-'));
  try {
    await run(ffmpeg, [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:duration=2',
      join(folder, 'sound.mp4'),
    ]);
    return Buffer.from(await readFile(join(folder, 'sound.mp4')));
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
};

/** An ffmpeg that can do everything we ask of one, and waits with its first video until it is let go. Never, if nobody does. */
export const heldFfmpeg = async (): Promise<{
  ffmpeg: string;
  letGo(): Promise<void>;
  remove(): Promise<void>;
}> => {
  const folder = await mkdtemp(join(tmpdir(), 'kataar-clip-'));
  const path = join(folder, 'ffmpeg');
  const script = [
    '#!/bin/sh',
    'case "$2" in -encoders|-filters) ;; *) until [ -e "$0.go" ]; do sleep 0.05; done;; esac',
    `exec '${ffmpeg}' "$@"`,
    '',
  ].join('\n');
  await writeFile(path, script, { mode: 0o755 });
  return {
    ffmpeg: path,
    letGo: () => writeFile(`${path}.go`, ''),
    remove: () => rm(folder, { recursive: true, force: true }),
  };
};

/** The same MOV with its pictures cut out, and a note that they lie in the file at `path`, as an editing program writes it. */
export const pointingTo = (path: string, clip: Buffer): Buffer => {
  const patched = Buffer.from(clip);
  const [mdat] = atomsIn(patched).filter(({ type }) => type === 'mdat');
  patched.fill(0, mdat!.start + 8, mdat!.end);
  return within(patched, ['moov', 'trak', 'mdia', 'minf', 'dinf', 'dref'], () => {
    const name = Buffer.from(path.length % 2 === 0 ? path : `${path}\0`);
    // A Macintosh alias: 150 bytes that say nothing here, then the absolute path (2), then the end (-1)
    const alias = Buffer.concat([
      Buffer.alloc(150),
      Buffer.from([0, 2, 0, name.length]),
      name,
      Buffer.from([0xff, 0xff, 0, 0]),
    ]);
    return Buffer.concat([
      Buffer.from([0, 0, 0, 0, 0, 0, 0, 1]),
      atom('alis', Buffer.concat([Buffer.alloc(4), alias])),
    ]);
  });
};

const atom = (type: string, body: Buffer): Buffer => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, body]);
};

const atomsIn = (bytes: Buffer): { type: string; start: number; end: number }[] => {
  const found = [];
  for (let start = 0; start + 8 <= bytes.length;) {
    const end = start + bytes.readUInt32BE(start);
    found.push({ type: bytes.toString('latin1', start + 4, start + 8), start, end });
    start = end;
  }
  return found;
};

/** With another body for the innermost of these, and every size around it right again. */
const within = (bytes: Buffer, [type, ...inner]: string[], change: () => Buffer): Buffer => {
  return Buffer.concat(
    atomsIn(bytes).map((one) => {
      if (one.type !== type) {
        return bytes.subarray(one.start, one.end);
      }
      return atom(
        one.type,
        inner.length > 0 ? within(bytes.subarray(one.start + 8, one.end), inner, change) : change(),
      );
    }),
  );
};
