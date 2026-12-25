import {
  HTTP_METHOD,
  type Json,
  MEDIA_FILE_STATUS,
  type NewPicture,
  type Picture,
  PICTURE_ERROR,
  PICTURE_PROBLEM,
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
        api<Json<NewPicture>>(HTTP_METHOD.POST, '/v1/pictures', {
          type: file.type,
          bytes: file.size,
        }),
      sendForMs: UPLOAD_SECONDS.picture * 1_000,
      sent: (id) => api<Json<PictureFile>>(HTTP_METHOD.POST, `/v1/pictures/${id}/sent`),
      look: (id) => api<Json<PictureFile>>(HTTP_METHOD.GET, `/v1/pictures/${id}`),
      resultOf: ({ status, problem, picture }) => {
        if (status === MEDIA_FILE_STATUS.REFUSED) {
          throw new ApiError(422, PICTURE_ERROR.REFUSED, refusedWords(problem));
        }
        return picture;
      },
      lookEveryMs: 1_000,
      lookForMs: 90_000,
      words: {
        lost: refusedWords(PICTURE_PROBLEM.MISSING),
        slow: 'Checking this picture takes longer than it should. Go on without it, and add it later on the page of the event.',
      },
    },
    signal,
    onProgress,
  );
