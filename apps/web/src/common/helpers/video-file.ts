import {
  isTooLong,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_SECONDS,
  VIDEO_TYPES,
  type VideoProblem,
} from '@kataar/shared';

export const VIDEO_LIMITS = `MP4, MOV or WebM, at most ${MAX_VIDEO_SECONDS} seconds and ${MAX_VIDEO_BYTES / 1024 / 1024} MB`;
const NOT_A_VIDEO = 'This file is not a video we can use. Send an MP4, MOV or WebM.';
const TOO_LONG = `This video is longer than ${MAX_VIDEO_SECONDS} seconds. Cut it, and choose it again.`;
const SMALLER = 'Save it in 1080p with 30 pictures a second, and choose it again.';
/** Some files never say how long they are. */
const READ_FOR_MS = 5_000;

/** What can be seen from here, before a phone sends 200 MB for nothing. What the file really is, only the worker finds out. */
export const videoProblem = (
  file: File,
  lengthOf = readLength,
): string | Promise<string | null> => {
  if (file.size === 0 || !(VIDEO_TYPES as readonly string[]).includes(file.type)) {
    return NOT_A_VIDEO;
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return 'This file is larger than 200 MB. Save it smaller, 1080p is plenty, and choose it again.';
  }
  return lengthOf(file).then((seconds) =>
    seconds !== null && isTooLong(seconds) ? TOO_LONG : null,
  );
};

/** Null when this browser cannot tell, which says nothing against the file. */
const readLength = (file: File) =>
  new Promise<number | null>((resolve) => {
    const address = URL.createObjectURL(file);
    const video = document.createElement('video');
    const answer = (seconds: number | null) => {
      clearTimeout(tooLate);
      URL.revokeObjectURL(address);
      resolve(seconds !== null && Number.isFinite(seconds) ? seconds : null);
    };
    const tooLate = setTimeout(answer, READ_FOR_MS, null);
    video.preload = 'metadata';
    video.addEventListener('loadedmetadata', () => answer(video.duration), { once: true });
    video.addEventListener('error', () => answer(null), { once: true });
    video.src = address;
  });

export const refusedVideo = (problem: VideoProblem | null): string => {
  switch (problem) {
    case 'not_a_video':
      return NOT_A_VIDEO;
    case 'too_long':
      return TOO_LONG;
    case 'too_large':
      return `There is more in this video than we can open. ${SMALLER}`;
    case 'too_slow':
      return `Preparing this video takes longer than we can give it. ${SMALLER}`;
    case 'missing':
      return 'The video did not arrive. Choose it again.';
    case 'failed':
    case null:
      return 'We could not prepare this video, and that is our fault. Choose it again.';
  }
};

/** 0:42 */
export const clockOf = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
