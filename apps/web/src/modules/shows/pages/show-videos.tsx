'use client';
import { EVENT_STATUS, GREETING_STATE } from '@kataar/shared';
import { LoadError } from '@/common/components/waiting';
import { useAccount } from '@/common/hooks/use-account';
import { REFRESH_MS, useAnswer } from '@/common/hooks/use-answer';
import { GreetingsPanel } from '@/modules/shows/components/greetings-panel';
import { VideoPanel } from '@/modules/shows/components/video-panel';
import { setupQuestion } from '@/modules/shows/services/shows-api';
import {
  askGreeting,
  changeGreeting,
  changeVideo,
  greetingsQuestion,
  removeGreeting,
} from '@/modules/shows/services/videos-api';
import type { ShowVideosProps } from '@/modules/shows/types/pages';
import type { VideoChange, WhichDates } from '@/modules/shows/types/services';

/** The worker needs about as long as the video lasts. */
const PREPARING_MS = 4_000;

/** The part of an event's page about its videos, for whoever may change events. A draft gets its own video in its form. */
export const ShowVideos = ({
  show: { id, name, status },
  performers,
  mayChange,
  hasEnded,
  ask,
}: ShowVideosProps) => {
  const { account } = useAccount();
  const setup = useAnswer(setupQuestion(id), { fresh: true });
  const onStage = performers.map((one) => `${one.id} ${one.name}`).join();
  const answer = useAnswer(onStage === '' ? null : greetingsQuestion(id, onStage), {
    keep: true,
    every: (known) =>
      !hasEnded &&
      (known?.some(({ state }) => state === GREETING_STATE.PREPARING) ? PREPARING_MS : REFRESH_MS),
  });
  const greetings = answer.data === null ? [] : answer.data;
  if (!setup.data) {
    return (
      setup.error && (
        <LoadError onRetry={setup.reload}>{`The video did not load. ${setup.error}`}</LoadError>
      )
    );
  }

  const { video, seriesId } = setup.data;
  const save = (change: VideoChange, which?: WhichDates) =>
    changeVideo(id, change, which).then(setup.reload);
  return (
    <>
      {status !== EVENT_STATUS.DRAFT && (
        <VideoPanel
          event={{ id, name, video }}
          mayChange={mayChange}
          onSave={(change) => ask((which) => save(change, which).then(() => which))}
          onPutBack={save}
        />
      )}
      {!greetings && answer.error && (
        <LoadError
          onRetry={answer.reload}
        >{`The greetings did not load. ${answer.error}`}</LoadError>
      )}
      {greetings && (!hasEnded || greetings.length > 0) && (
        <GreetingsPanel
          greetings={greetings}
          performers={performers}
          inSeries={seriesId !== null}
          mayAsk={!hasEnded}
          mayChange={mayChange}
          preferences={account.preferences}
          onAsk={(performerId) =>
            askGreeting(id, performerId).then(async (made) => {
              await answer.reload();
              return made;
            })
          }
          onChange={(greetingId, change) => changeGreeting(greetingId, change).then(answer.reload)}
          onRemove={(greetingId) => removeGreeting(greetingId).then(answer.reload)}
        />
      )}
    </>
  );
};
