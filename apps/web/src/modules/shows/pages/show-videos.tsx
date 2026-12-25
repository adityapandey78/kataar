'use client';
import { useCallback } from 'react';
import { LoadError } from '@/common/components/waiting';
import { useAccount } from '@/common/hooks/use-account';
import { useLoaded } from '@/common/hooks/use-loaded';
import { REFRESH_MS, useRefresh } from '@/common/hooks/use-refresh';
import type { Sales } from '@/common/services/sales';
import { GreetingsPanel } from '@/modules/shows/components/greetings-panel';
import { VideoPanel } from '@/modules/shows/components/video-panel';
import type { useWhichDates } from '@/modules/shows/hooks/use-which-dates';
import { fetchSetup, type WhichDates } from '@/modules/shows/services/shows-api';
import { askGreeting, changeGreeting, changeVideo, fetchGreetings, removeGreeting, type VideoChange } from '@/modules/shows/services/videos-api';

/** The worker needs about as long as the video lasts. */
const PREPARING_MS = 4_000;

interface Props {
  show: Pick<Sales['show'], 'id' | 'name' | 'status'>;
  performers: Sales['performers'];
  /** Not once it is cancelled. */
  mayChange: boolean;
  /** It is over or cancelled. */
  hasEnded: boolean;
  ask: ReturnType<typeof useWhichDates>['ask'];
}

/** The part of an event's page about its videos, for whoever may change events. A draft gets its own video in its form. */
export function ShowVideos({ show: { id, name, status }, performers, mayChange, hasEnded, ask }: Props) {
  const { account } = useAccount();
  const setup = useLoaded(useCallback(() => fetchSetup(id), [id]));
  // Greetings go with their performers, so they are asked for again when somebody leaves the list or has another name
  const onStage = performers.map((one) => `${one.id} ${one.name}`).join();
  const greetings = useLoaded(useCallback(() => (onStage === '' ? Promise.resolve([]) : fetchGreetings(id)), [id, onStage]));
  const isPreparing = greetings.data?.some(({ state }) => state === 'preparing') ?? false;
  useRefresh(greetings.reload, { every: isPreparing ? PREPARING_MS : REFRESH_MS, running: !hasEnded });
  if (!setup.data) return setup.error && <LoadError onRetry={setup.reload}>{`The video did not load. ${setup.error}`}</LoadError>;

  const { video, seriesId } = setup.data;
  const save = (change: VideoChange, which?: WhichDates) => changeVideo(id, change, which).then(setup.reload);
  return (
    <>
      {status !== 'draft' && <VideoPanel event={{ id, name, video }} mayChange={mayChange} onSave={(change) => ask((which) => save(change, which).then(() => which))} onPutBack={save} />}
      {!greetings.data && greetings.error && <LoadError onRetry={greetings.reload}>{`The greetings did not load. ${greetings.error}`}</LoadError>}
      {greetings.data && (!hasEnded || greetings.data.length > 0) && (
        <GreetingsPanel
          greetings={greetings.data}
          performers={performers}
          inSeries={seriesId !== null}
          mayAsk={!hasEnded}
          mayChange={mayChange}
          preferences={account.preferences}
          onAsk={(performerId) =>
            askGreeting(id, performerId).then(async (made) => {
              await greetings.reload();
              return made;
            })
          }
          onChange={(greetingId, change) => changeGreeting(greetingId, change).then(greetings.reload)}
          onRemove={(greetingId) => removeGreeting(greetingId).then(greetings.reload)}
        />
      )}
    </>
  );
}
