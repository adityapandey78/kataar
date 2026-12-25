import {
  type Greeting,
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
import { type Progress, sendFile } from '@/common/services/send-file';
import { partOf, type WhichDates } from '@/modules/shows/services/shows-api';

/** Sends a video and waits until it was made ready, which takes about as long as the video, and longer when others wait before it. */
export const sendVideo = (
  file: File,
  signal: AbortSignal,
  onProgress: (progress: Progress) => void,
): Promise<Video> =>
  sendFile(
    file,
    {
      expect: () =>
        api<Json<NewVideo>>(HTTP_METHOD.POST, '/v1/videos', { type: file.type, bytes: file.size }),
      sendForMs: UPLOAD_SECONDS.video * 1_000,
      sent: (id) => api<Json<VideoFile>>(HTTP_METHOD.POST, `/v1/videos/${id}/sent`),
      look: (id) => api<Json<VideoFile>>(HTTP_METHOD.GET, `/v1/videos/${id}`),
      resultOf: ({ status, problem, video }) => {
        if (status === MEDIA_FILE_STATUS.REFUSED) {
          throw new ApiError(422, VIDEO_ERROR.REFUSED, refusedVideo(problem));
        }
        return video;
      },
      lookEveryMs: 2_000,
      lookForMs: 1_200_000,
      words: {
        lost: refusedVideo(VIDEO_PROBLEM.MISSING),
        slow: 'Preparing this video takes longer than it should. Go on without it, and add it later on the page of the event.',
      },
    },
    signal,
    onProgress,
  );

export interface VideoChange {
  videoId: string | null;
  words: string | null;
}

export const changeVideo = (eventId: string, change: VideoChange, which?: WhichDates) =>
  api(HTTP_METHOD.PUT, partOf(eventId, '/video', which), change);

export type GreetingRow = Json<Greeting>;
/** `onStage`: who performs. Greetings go with their performers, so they are asked for again when somebody leaves the list or has another name. */
export const greetingsQuestion = (eventId: string, onStage: string) => ({
  key: ['shows', eventId, 'greetings', onStage],
  ask: () =>
    api<{ greetings: GreetingRow[] }>(HTTP_METHOD.GET, partOf(eventId, '/greetings')).then(
      ({ greetings }) => greetings,
    ),
});
/** The answer is the only one that ever has the link. */
export const askGreeting = (eventId: string, performerId: string) =>
  api<Json<NewGreeting>>(HTTP_METHOD.POST, partOf(eventId, '/greetings'), { performerId });
export const changeGreeting = (
  id: string,
  change: { shown: boolean; onAllDates: boolean; words: string | null },
) => api<GreetingRow>(HTTP_METHOD.PUT, `/v1/greetings/${id}`, change);
/** Ends the link, or deletes what came through it. */
export const removeGreeting = (id: string) => api(HTTP_METHOD.DELETE, `/v1/greetings/${id}`);
