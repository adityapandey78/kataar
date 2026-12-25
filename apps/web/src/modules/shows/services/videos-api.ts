import {
  type Greeting,
  type Json,
  type NewGreeting,
  type NewVideo,
  UPLOAD_SECONDS,
  type Video,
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
        api<Json<NewVideo>>('POST', '/v1/videos', { type: file.type, bytes: file.size }),
      sendForMs: UPLOAD_SECONDS.video * 1_000,
      sent: (id) => api<Json<VideoFile>>('POST', `/v1/videos/${id}/sent`),
      look: (id) => api<Json<VideoFile>>('GET', `/v1/videos/${id}`),
      resultOf: ({ status, problem, video }) => {
        if (status === 'refused') {
          throw new ApiError(422, 'video.refused', refusedVideo(problem));
        }
        return video;
      },
      lookEveryMs: 2_000,
      lookForMs: 1_200_000,
      words: {
        lost: refusedVideo('missing'),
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
  api('PUT', partOf(eventId, '/video', which), change);

export type GreetingRow = Json<Greeting>;
/** `onStage`: who performs. Greetings go with their performers, so they are asked for again when somebody leaves the list or has another name. */
export const greetingsQuestion = (eventId: string, onStage: string) => ({
  key: ['shows', eventId, 'greetings', onStage],
  ask: () =>
    api<{ greetings: GreetingRow[] }>('GET', partOf(eventId, '/greetings')).then(
      ({ greetings }) => greetings,
    ),
});
/** The answer is the only one that ever has the link. */
export const askGreeting = (eventId: string, performerId: string) =>
  api<Json<NewGreeting>>('POST', partOf(eventId, '/greetings'), { performerId });
export const changeGreeting = (
  id: string,
  change: { shown: boolean; onAllDates: boolean; words: string | null },
) => api<GreetingRow>('PUT', `/v1/greetings/${id}`, change);
/** Ends the link, or deletes what came through it. */
export const removeGreeting = (id: string) => api('DELETE', `/v1/greetings/${id}`);
