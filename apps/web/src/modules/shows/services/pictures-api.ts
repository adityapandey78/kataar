import {
  type Json,
  type NewPicture,
  type Picture,
  type PictureFile,
  UPLOAD_SECONDS,
} from '@kataar/shared';
import { api, ApiError } from '@/common/services/api';
import { type Progress, sendFile } from '@/common/services/send-file';
import { refusedWords } from '@/modules/shows/helpers/picture-file';

export type { Progress } from '@/common/services/send-file';

/** Sends a picture and waits until it was checked. */
export const sendPicture = (
  file: File,
  signal: AbortSignal,
  onProgress: (progress: Progress) => void,
): Promise<Picture> =>
  sendFile(
    file,
    {
      expect: () =>
        api<Json<NewPicture>>('POST', '/v1/pictures', { type: file.type, bytes: file.size }),
      sendForMs: UPLOAD_SECONDS.picture * 1_000,
      sent: (id) => api<Json<PictureFile>>('POST', `/v1/pictures/${id}/sent`),
      look: (id) => api<Json<PictureFile>>('GET', `/v1/pictures/${id}`),
      resultOf: ({ status, problem, picture }) => {
        if (status === 'refused') {
          throw new ApiError(422, 'picture.refused', refusedWords(problem));
        }
        return picture;
      },
      lookEveryMs: 1_000,
      lookForMs: 90_000,
      words: {
        lost: refusedWords('missing'),
        slow: 'Checking this picture takes longer than it should. Go on without it, and add it later on the page of the event.',
      },
    },
    signal,
    onProgress,
  );
