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
import { sendFile } from '@/common/services/send-file';
import type { Progress } from '@/common/types/services';
import type { GreetingLink } from '@/modules/greeting/types/services';

const buildPath = (token: string) => `/v1/greeting-links/${encodeURIComponent(token)}`;

export const greetingLinkQuery = (token: string) => ({
  key: ['greeting', token],
  fetch: (): Promise<GreetingLink> =>
    api<Json<GreetingInvitation>>(HTTP_METHOD.GET, buildPath(token)).then(
      (invitation) => ({ invitation, refusal: null, answeredAt: performance.now() }),
      (failure: unknown) => {
        if (isRefusal(failure)) {
          return { invitation: null, refusal: failure.message, answeredAt: performance.now() };
        }
        throw failure;
      },
    ),
});

/** Done once we have it: whoever sent it need not wait until it is prepared. Only behind three others of the same organizer it waits for its turn. */
export const sendGreeting =
  (token: string) =>
  (file: File, signal: AbortSignal, onProgress: (progress: Progress) => void) => {
    const confirmSent = (id: string) =>
      api<Json<VideoFile>>(HTTP_METHOD.POST, `${buildPath(token)}/videos/${id}/sent`);
    return sendFile(
      file,
      {
        createUpload: () =>
          api<Json<NewVideo>>(HTTP_METHOD.POST, `${buildPath(token)}/videos`, {
            type: file.type,
            bytes: file.size,
          }),
        sendForMs: UPLOAD_SECONDS.video * 1_000,
        confirmSent,
        checkStatus: confirmSent,
        toResult: () => true,
        pollIntervalMs: 4_000,
        pollTimeoutMs: 1_800_000,
        messages: {
          lost: refusedVideo(VIDEO_PROBLEM.MISSING),
          slow: 'Many others are sending videos right now, and yours did not get its turn. Choose it again in an hour.',
        },
      },
      signal,
      onProgress,
    );
  };
