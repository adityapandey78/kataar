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
import { sendFile } from '@/common/services/send-file';
import type { Progress } from '@/common/types/services';
import { refusedPictureText } from '@/modules/shows/helpers/picture-file';

export const sendPicture = (
  file: File,
  signal: AbortSignal,
  onProgress: (progress: Progress) => void,
): Promise<Picture> =>
  sendFile(
    file,
    {
      createUpload: () =>
        api<Json<NewPicture>>(HTTP_METHOD.POST, '/v1/pictures', {
          type: file.type,
          bytes: file.size,
        }),
      sendForMs: UPLOAD_SECONDS.picture * 1_000,
      confirmSent: (id) => api<Json<PictureFile>>(HTTP_METHOD.POST, `/v1/pictures/${id}/sent`),
      checkStatus: (id) => api<Json<PictureFile>>(HTTP_METHOD.GET, `/v1/pictures/${id}`),
      toResult: ({ status, problem, picture }) => {
        if (status === MEDIA_FILE_STATUS.REFUSED) {
          throw new ApiError(422, PICTURE_ERROR.REFUSED, refusedPictureText(problem));
        }
        return picture;
      },
      pollIntervalMs: 1_000,
      pollTimeoutMs: 90_000,
      messages: {
        lost: refusedPictureText(PICTURE_PROBLEM.MISSING),
        slow: 'Checking this picture takes longer than it should. Go on without it, and add it later on the page of the event.',
      },
    },
    signal,
    onProgress,
  );
