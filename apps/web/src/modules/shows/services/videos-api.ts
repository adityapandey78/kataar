import {
  HTTP_METHOD,
  type Json,
  MEDIA_FILE_STATUS,
  type NewGreeting,
  type NewVideo,
  UPLOAD_SECONDS,
  type Video,
  VIDEO_ERROR,
  VIDEO_PROBLEM,
  type VideoFile,
} from '@kataar/shared';
import { refusedVideo } from '@/common/helpers/video-file';
import { api, ApiError } from '@/common/services/api';
import { sendFile } from '@/common/services/send-file';
import type { Progress } from '@/common/types/services';
import { eventPartPath } from '@/modules/shows/services/shows-api';
import type { GreetingRow, VideoChange, WhichDates } from '@/modules/shows/types/services';

/** Takes about as long as the video, and longer when others wait before it. */
export const sendVideo = (
  file: File,
  signal: AbortSignal,
  onProgress: (progress: Progress) => void,
): Promise<Video> =>
  sendFile(
    file,
    {
      createUpload: () =>
        api<Json<NewVideo>>(HTTP_METHOD.POST, '/v1/videos', { type: file.type, bytes: file.size }),
      sendForMs: UPLOAD_SECONDS.video * 1_000,
      confirmSent: (id) => api<Json<VideoFile>>(HTTP_METHOD.POST, `/v1/videos/${id}/sent`),
      checkStatus: (id) => api<Json<VideoFile>>(HTTP_METHOD.GET, `/v1/videos/${id}`),
      toResult: ({ status, problem, video }) => {
        if (status === MEDIA_FILE_STATUS.REFUSED) {
          throw new ApiError(422, VIDEO_ERROR.REFUSED, refusedVideo(problem));
        }
        return video;
      },
      pollIntervalMs: 2_000,
      pollTimeoutMs: 1_200_000,
      messages: {
        lost: refusedVideo(VIDEO_PROBLEM.MISSING),
        slow: 'Preparing this video takes longer than it should. Go on without it, and add it later on the page of the event.',
      },
    },
    signal,
    onProgress,
  );

export const changeVideo = (eventId: string, change: VideoChange, which?: WhichDates) =>
  api(HTTP_METHOD.PUT, eventPartPath(eventId, '/video', which), change);

/** Greetings go with their performers, so `onStage` is in the key: they are asked for again when somebody leaves the list or has another name. */
export const greetingsQuery = (eventId: string, onStage: string) => ({
  key: ['shows', eventId, 'greetings', onStage],
  fetch: () =>
    api<{ greetings: GreetingRow[] }>(HTTP_METHOD.GET, eventPartPath(eventId, '/greetings')).then(
      ({ greetings }) => greetings,
    ),
});
/** The answer is the only one that ever has the link. */
export const createGreetingLink = (eventId: string, performerId: string) =>
  api<Json<NewGreeting>>(HTTP_METHOD.POST, eventPartPath(eventId, '/greetings'), { performerId });
export const changeGreeting = (
  id: string,
  change: { shown: boolean; onAllDates: boolean; words: string | null },
) => api<GreetingRow>(HTTP_METHOD.PUT, `/v1/greetings/${id}`, change);
/** Ends the link, or deletes what came through it. */
export const removeGreeting = (id: string) => api(HTTP_METHOD.DELETE, `/v1/greetings/${id}`);
