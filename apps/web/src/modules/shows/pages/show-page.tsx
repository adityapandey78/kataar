'use client';
import { type Dispatch, type SetStateAction, useEffect, useState } from 'react';
import { MINUTE_MS } from '@kataar/shared';
import { Missing } from '@/common/components/missing';
import { Page } from '@/common/components/page';
import { BlankRows, Panel } from '@/common/components/panel';
import { SalesReceipt } from '@/common/components/receipt';
import { BlankShowHero, HeroLayout, HeroPoster, ShowHero } from '@/common/components/show-hero';
import { BackLink } from '@/common/components/text-button';
import { LoadError, Loading, LoadingOrError } from '@/common/components/waiting';
import { ROUTE } from '@/common/constants/routes';
import { plural } from '@/common/helpers/format';
import { useAccount } from '@/common/hooks/use-account';
import { useApiQuery } from '@/common/hooks/use-api-query';
import type { Sales } from '@/common/types/services';
import { DraftHeadline } from '@/modules/shows/components/draft-headline';
import { FairnessPanel } from '@/modules/shows/components/fairness-panel';
import { LiveMark } from '@/modules/shows/components/live-mark';
import { SalesSwitch } from '@/modules/shows/components/sales-switch';
import { ShowHeading } from '@/modules/shows/components/show-heading';
import { ShowNotices } from '@/modules/shows/components/show-notices';
import { ShowPanels } from '@/modules/shows/components/show-panels';
import { StatusSentence } from '@/modules/shows/components/status-sentence';
import { SAVE_OUTCOME } from '@/modules/shows/constants/save-outcome';
import { countComingDrafts } from '@/modules/shows/helpers/coming-dates';
import { forgetSaveOutcome, readSaveOutcome } from '@/modules/shows/helpers/save-outcome';
import { ticketLimitText } from '@/modules/shows/helpers/ticket-form';
import { timesText } from '@/modules/shows/helpers/times-text';
import { useShowData, useShowStatus } from '@/modules/shows/hooks/use-show-data';
import { fairnessQuery } from '@/modules/shows/services/shows-api';
import type { SaveOutcome } from '@/modules/shows/types/helpers';

/** It adds up every sale of the event, and nobody acts on it within the minute. */
const FAIRNESS_REFRESH_MS = MINUTE_MS;

export const ShowPage = ({ eventId }: { eventId: string }) => {
  const data = useShowData(eventId);
  const [saveOutcome, setSaveOutcome] = useState(() => readSaveOutcome(eventId));
  useEffect(() => forgetSaveOutcome, []);

  const { sales, error, reloadSales } = data;
  if (sales === null) {
    return (
      <Page>
        <Missing what="event" href={ROUTE.EVENTS}>
          All events
        </Missing>
      </Page>
    );
  }
  if (!sales) {
    return (
      <Page showId={eventId}>
        {error ? (
          <ShowLoadError eventId={eventId} error={error} onRetry={reloadSales} />
        ) : (
          <BlankShow eventId={eventId} />
        )}
      </Page>
    );
  }
  return (
    <LoadedShow
      sales={sales}
      data={data}
      saveOutcome={saveOutcome}
      setSaveOutcome={setSaveOutcome}
    />
  );
};

const LoadedShow = ({
  sales,
  data,
  saveOutcome,
  setSaveOutcome,
}: {
  sales: Sales;
  data: ReturnType<typeof useShowData>;
  saveOutcome: SaveOutcome | null;
  setSaveOutcome: Dispatch<SetStateAction<SaveOutcome | null>>;
}) => {
  const { active } = useAccount();
  const { isDraft, isSelling, hasEnded, isStopped, canWrite } = useShowStatus(sales);
  const { seriesScope, orders, dates, reloadAll } = data;
  const { show } = sales;
  return (
    <Page showId={show.id}>
      <ShowNotices
        sales={sales}
        error={data.error}
        onRetry={data.reloadSales}
        saveOutcome={saveOutcome}
      />
      {seriesScope.question}
      <ShowHero
        show={show}
        selling={isSelling}
        heading={
          <ShowHeading
            sales={sales}
            live={
              isSelling && (
                <LiveMark
                  slug={active.slug}
                  eventId={show.id}
                  onRing={() => void Promise.all([reloadAll(), orders.reload()])}
                />
              )
            }
            action={
              !hasEnded &&
              !isStopped &&
              canWrite && (
                <SalesSwitch
                  show={show}
                  change={seriesScope.ask}
                  onChanged={() => {
                    setSaveOutcome(null);
                    return reloadAll();
                  }}
                />
              )
            }
          />
        }
        headline={
          isDraft ? (
            <DraftHeadline
              sales={sales}
              draftCount={dates ? countComingDrafts(show, dates) : 1}
              onPublished={async () => {
                await reloadAll();
                setSaveOutcome({ kind: SAVE_OUTCOME.ON_SALE });
              }}
            />
          ) : undefined
        }
      />
      <StatusSentence sales={sales} />
      <div className="mt-16 grid items-start gap-x-16 gap-y-14 lg:mt-20 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-14">
          <ShowPanels sales={sales} data={data} />
        </div>
        <div className="grid min-w-0 gap-12">
          {!isDraft && sales.money && <SalesReceipt receipt={sales.money} title="This event" />}
          <p className="text-mute">
            {timesText(show, sales.doorsAt)}{' '}
            {ticketLimitText(sales.maxTicketsPerHold, sales.maxTicketsPerPerson)} Seats are held for{' '}
            {plural(Math.round(sales.holdTtlSeconds / 60), 'minute')}.
          </p>
          {!isDraft && <Fairness eventId={show.id} isSelling={isSelling} />}
        </div>
      </div>
    </Page>
  );
};

const Fairness = ({ eventId, isSelling }: { eventId: string; isSelling: boolean }) => {
  const {
    data: report,
    error,
    reload,
  } = useApiQuery(fairnessQuery(eventId), { refetchInterval: isSelling && FAIRNESS_REFRESH_MS });
  if (report) {
    return <FairnessPanel report={report} />;
  }
  return (
    error && (
      <Panel title="Who got tickets">
        <LoadError onRetry={reload}>{error}</LoadError>
      </Panel>
    )
  );
};

const BlankShow = ({ eventId }: { eventId: string }) => (
  <Loading what="this event" isMain>
    <BlankShowHero showId={eventId} />
    <div className="mt-16 lg:mt-20">
      <Panel title="By section">
        <BlankRows rows={3} />
      </Panel>
    </div>
  </Loading>
);

const ShowLoadError = ({
  eventId,
  error,
  onRetry,
}: {
  eventId: string;
  error: string;
  onRetry(): unknown;
}) => (
  <HeroLayout poster={<HeroPoster showId={eventId} />}>
    <div>
      <LoadingOrError what="this event" error={error} onRetry={onRetry} />
      <BackLink href={ROUTE.EVENTS} className="mt-4">
        All events
      </BackLink>
    </div>
  </HeroLayout>
);
