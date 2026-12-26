'use client';
import { EVENT_STATUS, GREETING_STATE } from '@kataar/shared';
import { LoadError } from '@/common/components/waiting';
import { useAccount } from '@/common/hooks/use-account';
import { REFRESH_MS, useApiQuery } from '@/common/hooks/use-api-query';
import { GreetingsPanel } from '@/modules/shows/components/greetings-panel';
import { VideoPanel } from '@/modules/shows/components/video-panel';
import { setupQuery } from '@/modules/shows/services/shows-api';
import {
  changeGreeting,
  changeVideo,
  createGreetingLink,
  greetingsQuery,
  removeGreeting,
} from '@/modules/shows/services/videos-api';
import type { ShowVideosProps } from '@/modules/shows/types/pages';
import type { VideoChange, WhichDates } from '@/modules/shows/types/services';

/** The worker needs about as long as the video lasts. */
const VIDEO_PREPARING_REFRESH_MS = 4_000;

export const ShowVideos = ({
  show: { id, name, status },
  performers,
  mayChange,
  hasEnded,
  ask,
}: ShowVideosProps) => {
  const { account } = useAccount();
  const setup = useApiQuery(setupQuery(id), { skipCache: true });
  const performersKey = performers.map((performer) => `${performer.id} ${performer.name}`).join();
  const greetingsAnswer = useApiQuery(
    performersKey === '' ? null : greetingsQuery(id, performersKey),
    {
      keepPrevious: true,
      refetchInterval: (known) =>
        !hasEnded &&
        (known?.some(({ state }) => state === GREETING_STATE.PREPARING)
          ? VIDEO_PREPARING_REFRESH_MS
          : REFRESH_MS),
    },
  );
  const greetings = greetingsAnswer.data === null ? [] : greetingsAnswer.data;
  if (!setup.data) {
    return (
      setup.error && (
        <LoadError onRetry={setup.reload}>{`The video did not load. ${setup.error}`}</LoadError>
      )
    );
  }

  const { video, seriesId } = setup.data;
  const save = (change: VideoChange, scope?: WhichDates) =>
    changeVideo(id, change, scope).then(setup.reload);
  return (
    <>
      {status !== EVENT_STATUS.DRAFT && (
        <VideoPanel
          event={{ id, name, video }}
          mayChange={mayChange}
          onSave={(change) => ask((scope) => save(change, scope).then(() => scope))}
          onPutBack={save}
        />
      )}
      {!greetings && greetingsAnswer.error && (
        <LoadError
          onRetry={greetingsAnswer.reload}
        >{`The greetings did not load. ${greetingsAnswer.error}`}</LoadError>
      )}
      {greetings && (!hasEnded || greetings.length > 0) && (
        <GreetingsPanel
          greetings={greetings}
          performers={performers}
          inSeries={seriesId !== null}
          mayAsk={!hasEnded}
          mayChange={mayChange}
          preferences={account.preferences}
          onAsk={async (performerId) => {
            const newLink = await createGreetingLink(id, performerId);
            await greetingsAnswer.reload();
            return newLink;
          }}
          onChange={(greetingId, change) =>
            changeGreeting(greetingId, change).then(greetingsAnswer.reload)
          }
          onRemove={(greetingId) => removeGreeting(greetingId).then(greetingsAnswer.reload)}
        />
      )}
    </>
  );
};
