import type { Json, NewPicture, Picture, PictureFile } from '@kataar/shared';
import { api, ApiError, NoAnswer } from '@/common/services/api';
import { refusedWords } from '@/modules/shows/helpers/picture-file';

const LOOK_EVERY_MS = 1_000;
const LOOK_FOR_MS = 90_000;
/** As long as the address takes a file. Not by its `expiresAt`: the clock of a phone can be wrong. */
const SEND_FOR_MS = 600_000;

export type Progress = { step: 'sending'; /** 0 to 1. */ share: number } | { step: 'checking' };

/** Sends a picture to the storage and waits until it was checked. The file does not pass through the API. */
export async function sendPicture(file: File, signal: AbortSignal, onProgress: (progress: Progress) => void): Promise<Picture> {
  onProgress({ step: 'sending', share: 0 });
  const { id, upload } = await api<Json<NewPicture>>('POST', '/v1/pictures', { type: file.type, bytes: file.size });
  signal.throwIfAborted();
  await put(file, upload, signal, (share) => onProgress({ step: 'sending', share }));
  onProgress({ step: 'checking' });
  let answer = await api<Json<PictureFile>>('POST', `/v1/pictures/${id}/sent`);
  for (const until = Date.now() + LOOK_FOR_MS; Date.now() < until; ) {
    signal.throwIfAborted();
    if (answer.picture) return answer.picture;
    if (answer.status === 'refused') throw new ApiError(422, 'picture.refused', refusedWords(answer.problem));
    await new Promise((resolve) => setTimeout(resolve, LOOK_EVERY_MS));
    // The file is there. A connection that is gone for a moment does not undo that
    answer = await api<Json<PictureFile>>('GET', `/v1/pictures/${id}`).catch((error: unknown) => {
      if (error instanceof NoAnswer) return answer;
      throw error;
    });
  }
  throw new ApiError(504, 'picture.slow', 'Checking this picture takes longer than it should. Go on without it, and add it later on the page of the event.');
}

/** `fetch` cannot say how much of a file is gone, and on a phone that is a minute of nothing. */
const put = (file: File, { url, headers }: Json<NewPicture>['upload'], signal: AbortSignal, onShare: (share: number) => void) =>
  new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url);
    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value);
    request.timeout = SEND_FOR_MS;
    request.upload.onprogress = ({ loaded, total }) => onShare(loaded / total);
    request.onload = () => (request.status < 300 ? resolve() : reject(new ApiError(request.status, 'picture.not_sent', refusedWords('missing'))));
    request.onerror = request.ontimeout = () => reject(new NoAnswer(false));
    request.onabort = () => reject(signal.reason as Error);
    signal.addEventListener('abort', () => request.abort(), { once: true });
    request.send(file);
  });
