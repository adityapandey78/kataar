import { isTooLong, VIDEO_PROBLEM, type VideoProblem } from '@kataar/shared';
import {
  MAX_VIDEO_DOTS,
  MAX_VIDEO_PIXELS,
  MAX_VIDEO_SIDE,
  MIN_VIDEO_SIDE,
} from '@/common/constants/media.js';
import { STREAM_KIND, VIDEO_CONTAINER, type VideoContainer } from '@/worker/constants/worker.js';

const EBML = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);
/** The kinds of box an MP4 or a MOV begins with. */
const FIRST_BOXES = new Set(['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip']);

/** What a file is by its first bytes, whatever its name and its sender say. Null: none of ours, such as a playlist, which only names other files. */
export const containerOf = (bytes: Uint8Array): VideoContainer | null => {
  const start = Buffer.from(bytes.subarray(0, 8));
  if (start.subarray(0, 4).equals(EBML)) {
    return VIDEO_CONTAINER.MATROSKA;
  }
  return FIRST_BOXES.has(start.toString('latin1', 4, 8)) ? VIDEO_CONTAINER.MOV : null;
};

/** The part of ffprobe's answer that we ask for. */
export interface Probe {
  streams?: Stream[];
  format?: { duration?: string };
}
interface Stream {
  index: number;
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  color_transfer?: string;
  /** "30000/1001" */
  avg_frame_rate?: string;
  /** Only some kinds of file count them. */
  nb_frames?: string;
  disposition?: { attached_pic?: number };
}

const PICTURE_CODECS = new Set(['h264', 'hevc', 'vp8', 'vp9', 'av1', 'mpeg4']);
const SOUND_CODECS = new Set([
  'aac',
  'mp3',
  'opus',
  'vorbis',
  'pcm_s16le',
  'pcm_s16be',
  'pcm_s24le',
  'pcm_s24be',
]);
/** Every decoder that may open a file of a stranger: each other one is one more way in. */
export const DECODERS = [
  ...PICTURE_CODECS,
  'libdav1d',
  'libaom-av1',
  ...SOUND_CODECS,
  'mp3float',
].join(',');

/** HLG, as phones film, and PQ. */
export const HDR_TRANSFERS = ['arib-std-b67', 'smpte2084'] as const;
export type HdrTransfer = (typeof HDR_TRANSFERS)[number];

/** Which tracks to use. `light` when there is more of it than an ordinary screen shows. */
export type Judged =
  | { problem: VideoProblem }
  | { problem: null; picture: number; sound: number | null; light: HdrTransfer | null };

const NOT_A_VIDEO: Judged = { problem: VIDEO_PROBLEM.NOT_A_VIDEO };

/** How many pictures it has, or not a number when it does not say. Then only the time it takes can end it. */
const picturesIn = (
  { nb_frames: counted, avg_frame_rate: rate = '' }: Stream,
  seconds: number,
): number => {
  const [pictures, per] = rate.split('/').map(Number);
  return Number(counted) || (pictures! / per!) * seconds;
};

export const judgeVideo = ({ streams = [], format }: Probe): Judged => {
  const pictures = streams.filter(
    (stream) => stream.codec_type === STREAM_KIND.VIDEO && stream.disposition?.attached_pic !== 1,
  );
  const [picture] = pictures;
  const { width = 0, height = 0, codec_name: codec = '' } = picture ?? {};
  if (
    !picture ||
    pictures.length > 1 ||
    !PICTURE_CODECS.has(codec) ||
    Math.min(width, height) < MIN_VIDEO_SIDE
  ) {
    return NOT_A_VIDEO;
  }

  const sounds = streams.filter((stream) => stream.codec_type === STREAM_KIND.AUDIO);
  const sound = sounds.find((stream) => SOUND_CODECS.has(stream.codec_name ?? ''));
  if (sounds.length > 0 && !sound) {
    return NOT_A_VIDEO;
  }

  if (Math.max(width, height) > MAX_VIDEO_SIDE || width * height > MAX_VIDEO_PIXELS) {
    return { problem: VIDEO_PROBLEM.TOO_LARGE };
  }
  // Without a length it is measured on what we make of it
  const seconds = Number(format?.duration);
  if (isTooLong(seconds)) {
    return { problem: VIDEO_PROBLEM.TOO_LONG };
  }
  if (width * height * picturesIn(picture, seconds) > MAX_VIDEO_DOTS) {
    return { problem: VIDEO_PROBLEM.TOO_LARGE };
  }
  return {
    problem: null,
    picture: picture.index,
    sound: sound?.index ?? null,
    light: HDR_TRANSFERS.find((one) => one === picture.color_transfer) ?? null,
  };
};
