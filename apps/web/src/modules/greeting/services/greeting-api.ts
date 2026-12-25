import { type GreetingInvitation, type Json, type NewVideo, UPLOAD_SECONDS, type VideoFile } from '@kataar/shared';
import { refusedVideo } from '@/common/helpers/video-file';
import { api, isRefusal } from '@/common/services/api';
import { type Progress, sendFile } from '@/common/services/send-file';

const pathOf = (token: string) => `/v1/greeting-links/${encodeURIComponent(token)}`;

/** A link that is over stays over. What only failed to load is asked for again. */
export const openLink = (token: string) =>
  api<Json<GreetingInvitation>>('GET', pathOf(token)).then(
    (invitation) => ({ invitation }),
    (failure: unknown) => {
      if (isRefusal(failure)) return { refusal: failure.message };
      throw failure;
    },
  );

/** Done once we have it: whoever sent it need not wait until it is prepared. Only behind three others of the same organizer it waits for its turn. */
export const sendGreeting = (token: string) => (file: File, signal: AbortSignal, onProgress: (progress: Progress) => void) => {
  const sent = (id: string) => api<Json<VideoFile>>('POST', `${pathOf(token)}/videos/${id}/sent`);
  return sendFile(
    file,
    {
      expect: () => api<Json<NewVideo>>('POST', `${pathOf(token)}/videos`, { type: file.type, bytes: file.size }),
      sendForMs: UPLOAD_SECONDS.video * 1_000,
      sent,
      look: sent,
      resultOf: () => true,
      lookEveryMs: 4_000,
      lookForMs: 1_800_000,
      words: { lost: refusedVideo('missing'), slow: 'Many others are sending videos right now, and yours did not get its turn. Choose it again in an hour.' },
    },
    signal,
    onProgress,
  );
};
