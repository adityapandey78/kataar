import {
  type GreetingInvitation,
  HTTP_METHOD,
  type Json,
  type NewVideo,
  UPLOAD_SECONDS,
  VIDEO_PROBLEM,
  type VideoFile,
} from '@kataar/shared';
import { refusedVideo } from '@/common/helpers/video-file';
import { api, isRefusal } from '@/common/services/api';
import { type Progress, sendFile } from '@/common/services/send-file';

const pathOf = (token: string) => `/v1/greeting-links/${encodeURIComponent(token)}`;

export interface Link {
  invitation: Json<GreetingInvitation> | null;
  /** The link is over, and stays so. What only failed to load is asked for again. */
  refusal: string | null;
  /** When. It tells two answers apart that say the same. */
  answered: number;
}

export const linkQuestion = (token: string) => ({
  key: ['greeting', token],
  ask: (): Promise<Link> =>
    api<Json<GreetingInvitation>>(HTTP_METHOD.GET, pathOf(token)).then(
      (invitation) => ({ invitation, refusal: null, answered: performance.now() }),
      (failure: unknown) => {
        if (isRefusal(failure)) {
          return { invitation: null, refusal: failure.message, answered: performance.now() };
        }
        throw failure;
      },
    ),
});

/** Done once we have it: whoever sent it need not wait until it is prepared. Only behind three others of the same organizer it waits for its turn. */
export const sendGreeting =
  (token: string) =>
  (file: File, signal: AbortSignal, onProgress: (progress: Progress) => void) => {
    const sent = (id: string) =>
      api<Json<VideoFile>>(HTTP_METHOD.POST, `${pathOf(token)}/videos/${id}/sent`);
    return sendFile(
      file,
      {
        expect: () =>
          api<Json<NewVideo>>(HTTP_METHOD.POST, `${pathOf(token)}/videos`, {
            type: file.type,
            bytes: file.size,
          }),
        sendForMs: UPLOAD_SECONDS.video * 1_000,
        sent,
        look: sent,
        resultOf: () => true,
        lookEveryMs: 4_000,
        lookForMs: 1_800_000,
        words: {
          lost: refusedVideo(VIDEO_PROBLEM.MISSING),
          slow: 'Many others are sending videos right now, and yours did not get its turn. Choose it again in an hour.',
        },
      },
      signal,
      onProgress,
    );
  };
