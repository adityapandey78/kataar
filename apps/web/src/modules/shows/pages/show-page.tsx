'use client';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import {
  DATE_SCOPE,
  EVENT_STATUS,
  EXPLORE_STATE,
  LISTING_POINT,
  type ListingPoint,
  PAYOUT_CURRENCY,
  PERMISSION,
  type RoomFigures,
  salesEndOf,
  WAITING_STEP,
} from '@kataar/shared';
import { CopyButton } from '@/common/components/copy-button';
import { Headline } from '@/common/components/headline';
import { Copy, Edit, Open, People, Ticket, Trash } from '@/common/components/icons';
import { Missing } from '@/common/components/missing';
import { Notice } from '@/common/components/notice';
import { NoOrdersYet, OrderRows, OrderRowsBlank } from '@/common/components/order-rows';
import { Page } from '@/common/components/page';
import { Panel, RowsBlank } from '@/common/components/panel';
import { ReceiptPaper } from '@/common/components/receipt';
import { ShowHero, ShowHeroBlank, Stage, StagePoster } from '@/common/components/show-hero';
import { ShowLabel } from '@/common/components/show-label';
import { Strokes } from '@/common/components/strokes';
import { ActionLink, BackLink, ConfirmButton } from '@/common/components/text-button';
import { Loading, LoadError, Waiting } from '@/common/components/waiting';
import { NOTICE_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { SHOW_STATE } from '@/common/constants/show-state';
import { eventDays } from '@/common/helpers/event-days';
import {
  formatCount,
  formatDateTime,
  formatDay,
  formatDayTime,
  plural,
} from '@/common/helpers/format';
import { firstSale } from '@/common/helpers/order-words';
import { leavesFrom, payoutDay } from '@/common/helpers/payout-day';
import { hasEnded, showState } from '@/common/helpers/show-state';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { REFRESH_MS, useAnswer } from '@/common/hooks/use-answer';
import { useServerClock } from '@/common/hooks/use-server-time';
import { ordersQuestion, salesQuestion } from '@/common/services/sales';
import type { Orders, Sales } from '@/common/types/services';
import { AboutPanel } from '@/modules/shows/components/about-panel';
import { BatchesPanel } from '@/modules/shows/components/batches-panel';
import { CancelEvent, RefundsUnderway } from '@/modules/shows/components/cancel-event';
import { DatePanel } from '@/modules/shows/components/date-panel';
import { DatesPanel } from '@/modules/shows/components/dates-panel';
import { ExplorePanel } from '@/modules/shows/components/explore-panel';
import { FairnessPanel } from '@/modules/shows/components/fairness-panel';
import { ListingCheck } from '@/modules/shows/components/listing-check';
import { LiveMark } from '@/modules/shows/components/live-mark';
import { OpeningPanel } from '@/modules/shows/components/opening-panel';
import { PeoplePanel } from '@/modules/shows/components/people-panel';
import { PosterPanel } from '@/modules/shows/components/poster-panel';
import { RoomPanel } from '@/modules/shows/components/room-panel';
import { RulesPanel } from '@/modules/shows/components/rules-panel';
import { SalesSwitch } from '@/modules/shows/components/sales-switch';
import { SectionLines } from '@/modules/shows/components/section-sales';
import { TypePanel } from '@/modules/shows/components/type-panel';
import { VisitPanel } from '@/modules/shows/components/visit-panel';
import { putOnSale } from '@/modules/shows/constants/put-on-sale';
import { NEXT_STEP, SAVE_OUTCOME } from '@/modules/shows/constants/save-outcome';
import { comingDates, comingDrafts } from '@/modules/shows/helpers/dates';
import { limitWords, sameAgain } from '@/modules/shows/helpers/event-form';
import { cardOfSales } from '@/modules/shows/helpers/listing-card';
import { endAt, listingOfSales } from '@/modules/shows/helpers/listing-check';
import { forget, newsOf } from '@/modules/shows/helpers/news';
import { newsNotice } from '@/modules/shows/helpers/notices';
import { draftDeleted, endSaved, onSale, rulesSaved } from '@/modules/shows/helpers/says';
import { timesWords } from '@/modules/shows/helpers/times-words';
import { useWhichDates } from '@/modules/shows/hooks/use-which-dates';
import { ShowVideos } from '@/modules/shows/pages/show-videos';
import {
  addDates,
  changeBatches,
  changeDescription,
  changeExplore,
  changePeople,
  changePoster,
  changeRules,
  changeOpening,
  changeType,
  changeVisit,
  createShow,
  datesQuestion,
  deleteShow,
  fairnessQuestion,
  fetchCancellation,
  fetchDates,
  moveShow,
  placeQuestion,
  publishShow,
  roomQuestion,
  sayAllAges,
  sayEnd,
} from '@/modules/shows/services/shows-api';
import type { Way } from '@/modules/shows/types/components';
import type { News } from '@/modules/shows/types/helpers';

/** Sales open with the event, or later. Both are written the same way, so they compare as they are. */
const onSaleSince = (publishedAt: string, salesOpenAt: string | null) =>
  salesOpenAt && salesOpenAt > publishedAt ? salesOpenAt : publishedAt;

const isSelling = (sales: Sales | null | undefined) => {
  if (!sales) {
    return false;
  }
  const state = showState(sales.show, sales.now);
  return state !== SHOW_STATE.DRAFT && !hasEnded(state);
};

/** The queue moves faster than sales do. */
const ROOM_MS = 3_000;
/** It adds up every sale of the event, and nobody acts on it within the minute. */
const FAIRNESS_MS = 60_000;

export const ShowPage = ({ eventId }: { eventId: string }) => {
  const { account, active, can } = useAccount();
  const mayReadOrders = can(PERMISSION.ORDER_READ);
  // The panels below begin their forms with it
  const {
    data: sales,
    error,
    reload,
  } = useAnswer(salesQuestion(eventId), {
    fresh: true,
    every: (known) => isSelling(known) && REFRESH_MS,
  });
  const state = sales && showState(sales.show, sales.now);
  const selling = isSelling(sales);
  const whileSelling = { every: selling && REFRESH_MS };
  const orders = useAnswer(
    mayReadOrders ? ordersQuestion({ eventId, limit: 10 }) : null,
    whileSelling,
  );
  const onExplore = sales?.show.explore.state === EXPLORE_STATE.SHOWN && selling;
  // The shelves are up to some seconds old, so what was just saved may not show in the first answer
  const place = useAnswer(onExplore ? placeQuestion(eventId) : null, whileSelling);
  const inSeries = Boolean(sales?.show.seriesId);
  const dates = useAnswer(inSeries ? datesQuestion(eventId) : null, {
    ...whileSelling,
    keep: true,
  });
  const coming = sales && dates.data ? comingDates(sales.show, dates.data) : [];
  const countComing = async () =>
    sales ? comingDates(sales.show, await fetchDates(eventId)).length : 0;
  const which = useWhichDates(
    sales ? formatDay(sales.show.startsAt, sales.show.venue.timezone) : '',
    inSeries && !dates.data ? countComing : coming.length,
  );
  const [asked, setAsked] = useState<Partial<Record<ListingPoint, number>>>({});
  const [news, setNews] = useState(() => newsOf(eventId));
  useEffect(() => forget, []);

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
        {error ? <DidNotLoad {...{ eventId, error, reload }} /> : <Blank eventId={eventId} />}
      </Page>
    );
  }

  const { show } = sales;
  const draft = state === SHOW_STATE.DRAFT;
  // Everybody has been told that it is off, and the API changes nothing about it any more
  const mayChange = can(PERMISSION.CATALOG_WRITE) && state !== SHOW_STATE.CANCELLED;
  // Sales can go on until the end, so an event on sale may have begun days ago
  const hasBegun = Date.parse(show.startsAt) <= Date.parse(sales.now);
  // From then on buyers can ask for their money, so it takes who may give it back
  const mayMove =
    selling &&
    !hasBegun &&
    !show.isPass &&
    show.cancelledAt === null &&
    show.stoppedBecause === null &&
    can(PERMISSION.CATALOG_WRITE) &&
    can(PERMISSION.ORDER_REFUND);
  const listing = listingOfSales(sales);
  /** A draft is changed in its form, and an event on sale in the panels below. */
  const wayTo = (point: ListingPoint): Way => {
    if (point === LISTING_POINT.ADDRESS) {
      return { href: `${ROUTE.VENUES}/${sales.place.venueId}` };
    }
    if (draft) {
      return { href: `${ROUTE.EVENTS}/${show.id}/edit` };
    }
    return {
      press: () => setAsked((before) => ({ ...before, [point]: (before[point] ?? 0) + 1 })),
    };
  };
  const reloadAll = () => Promise.all([reload(), place.reload(), dates.reload()]);
  return (
    <Page showId={show.id}>
      {error && (
        <div className="mb-8">
          <LoadError onRetry={reload}>{error}</LoadError>
        </div>
      )}
      {/* The answer may have been lost on the way, and the event be on sale after all */}
      {news && (draft || news.kind !== SAVE_OUTCOME.NOT_ON_SALE) && (
        <div className="mb-8">
          <Outcome news={news} show={show} opensLater={state === SHOW_STATE.OPENS_LATER} />
        </div>
      )}
      {show.stoppedBecause !== null && selling && (
        <div className="mb-8">
          <Notice tone={NOTICE_TONE.CAREFUL} title="Sales stopped by Kataar">
            {show.stoppedBecause} Tickets sold stay as they are, and the money of this event is not
            paid out until this is settled. Answer our email and tell us what we should know. If
            everything is in order, sales open again on the same day.
          </Notice>
        </div>
      )}
      {which.question}
      <ShowHero
        show={show}
        selling={selling}
        heading={
          <Heading
            sales={sales}
            live={
              selling && (
                <LiveMark
                  slug={active.slug}
                  eventId={show.id}
                  onRing={() => void Promise.all([reloadAll(), orders.reload()])}
                />
              )
            }
            action={
              !(state && hasEnded(state)) &&
              show.stoppedBecause === null &&
              can(PERMISSION.CATALOG_WRITE) && (
                <SalesSwitch
                  show={show}
                  change={which.ask}
                  onChanged={() => {
                    setNews(null);
                    return reloadAll();
                  }}
                />
              )
            }
          />
        }
        instead={
          draft ? (
            <Draft
              sales={sales}
              drafts={dates.data ? comingDrafts(show, dates.data) : 1}
              onPublished={async () => {
                await reloadAll();
                setNews({ kind: SAVE_OUTCOME.ON_SALE });
              }}
            />
          ) : undefined
        }
      />
      <Said sales={sales} />
      <div className="mt-16 grid items-start gap-x-16 gap-y-14 lg:mt-20 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-14">
          {state === SHOW_STATE.CANCELLED && <RefundsUnderway eventId={show.id} />}
          {selling && <AtTheDoor sales={sales} change={which.ask} onChanged={reloadAll} />}
          {mayMove && (
            <DatePanel
              name={show.name}
              times={{ ...show, doorsAt: sales.doorsAt, endIsGuess: sales.endIsGuess }}
              timezone={show.venue.timezone}
              now={Date.parse(sales.now)}
              hourCycle={account.preferences.hourCycle}
              keepsBatches={sales.batches.some(({ opensAt, endsAt }) =>
                [opensAt, endsAt].some((at) => at !== null && at > sales.now),
              )}
              onAsk={() => fetchCancellation(show.id)}
              onMove={(to) => moveShow(show.id, show, to).finally(reloadAll)}
            />
          )}
          <Panel title="By section">
            <SectionLines sections={sales.sections} />
            {(sales.waiting > 0 || (selling && show.available === 0)) && (
              <p className="mt-4 text-mute">
                {sales.waiting > 0
                  ? `At least ${formatCount(sales.waiting)}`
                  : `Fewer than ${WAITING_STEP}`}{' '}
                people wait for places.
              </p>
            )}
          </Panel>
          <BatchesPanel
            sales={sales}
            mayChange={selling && mayChange}
            hourCycle={account.preferences.hourCycle}
            onSave={(ticketType, seen, batches) =>
              changeBatches(show.id, ticketType, seen, batches).finally(reloadAll)
            }
          />
          {state !== SHOW_STATE.OVER && dates.data !== undefined && (
            <DatesPanel
              show={show}
              doorsAt={sales.doorsAt}
              dates={dates.data}
              now={sales.now}
              mayChange={mayChange && show.stoppedBecause === null}
              hourCycle={account.preferences.hourCycle}
              onAdd={(more) => addDates(show.id, more).then(reloadAll)}
              onPublish={(draftId) =>
                publishShow(draftId, undefined, DATE_SCOPE.ALL_COMING).then(reloadAll)
              }
            />
          )}
          {mayChange && !hasBegun && (
            <ListingCheck
              listing={listing}
              card={cardOfSales(sales, coming)}
              now={sales.now}
              hourCycle={account.preferences.hourCycle}
              wayTo={wayTo}
              isFinal={!draft}
              onEnd={(time) =>
                which
                  .ask((dates) =>
                    sayEnd(
                      show.id,
                      show,
                      time === null ? show.endsAt! : endAt(listing.times, time, listing.timezone),
                      dates,
                    ),
                  )
                  .finally(reloadAll)
              }
              onAllAges={() => which.ask((dates) => sayAllAges(show.id, dates)).finally(reloadAll)}
              says={{ end: endSaved(show.name), allAges: rulesSaved(show.name) }}
            />
          )}
          {selling &&
            state !== SHOW_STATE.CLOSED &&
            state !== SHOW_STATE.STARTED &&
            !show.isPass && (
              <ExplorePanel
                name={show.name}
                event={sales}
                explore={show.explore}
                place={place.data ?? null}
                starts={hasBegun ? null : formatDay(show.startsAt, show.venue.timezone)}
                sold={show.sold}
                fromExplore={sales.fromExplore}
                mayChange={can(PERMISSION.CATALOG_WRITE)}
                onSave={(on) =>
                  which.ask((dates) => changeExplore(show.id, on, dates)).then(reloadAll)
                }
              />
            )}
          {!draft && (
            <PosterPanel
              event={show}
              mayChange={mayChange}
              asked={asked.poster}
              onSave={(picture) =>
                which
                  .ask((dates) => changePoster(show.id, picture?.id ?? null, dates))
                  .then(reloadAll)
              }
            />
          )}
          {!draft && (
            <AboutPanel
              name={show.name}
              text={sales.description}
              mayChange={mayChange}
              asked={asked.about}
              onSave={(words) =>
                which.ask((dates) => changeDescription(show.id, words, dates)).then(reloadAll)
              }
            />
          )}
          {!draft && (
            <PeoplePanel
              name={show.name}
              event={sales}
              mayChange={mayChange}
              onSave={(people, seen) =>
                which.ask((dates) => changePeople(show.id, seen, people, dates)).finally(reloadAll)
              }
            />
          )}
          {can(PERMISSION.CATALOG_WRITE) && (
            <ShowVideos
              show={show}
              performers={sales.performers}
              mayChange={mayChange}
              hasEnded={Boolean(state && hasEnded(state))}
              ask={which.ask}
            />
          )}
          {!draft && (
            <TypePanel
              name={show.name}
              event={sales}
              mayChange={mayChange}
              asked={asked.type}
              onSave={(kind) =>
                which.ask((dates) => changeType(show.id, kind, dates)).then(reloadAll)
              }
            />
          )}
          {!draft && (
            <VisitPanel
              name={show.name}
              event={sales}
              mayChange={mayChange}
              asked={(asked.level ?? 0) + (asked.weather ?? 0)}
              onSave={(visit) =>
                which.ask((dates) => changeVisit(show.id, visit, dates)).then(reloadAll)
              }
            />
          )}
          {!draft && (
            <RulesPanel
              name={show.name}
              event={sales}
              mayChange={mayChange}
              asked={(asked.age ?? 0) + (asked.language ?? 0)}
              onSave={(rules) =>
                which.ask((dates) => changeRules(show.id, rules, dates)).then(reloadAll)
              }
            />
          )}
          {!draft && mayReadOrders && <TheOrders eventId={show.id} {...orders} />}
          {selling && <CancelEvent show={show} onChanged={reloadAll} />}
        </div>
        <div className="grid min-w-0 gap-12">
          {!draft && sales.money && <ReceiptPaper receipt={sales.money} title="This event" />}
          <p className="text-mute">
            {timesWords(show, sales.doorsAt)}{' '}
            {limitWords(sales.maxTicketsPerHold, sales.maxTicketsPerPerson)} Seats are held for{' '}
            {plural(Math.round(sales.holdTtlSeconds / 60), 'minute')}.
          </p>
          {!draft && <Fairness eventId={show.id} selling={selling} />}
        </div>
      </div>
    </Page>
  );
};

const Blank = ({ eventId }: { eventId: string }) => {
  return (
    <Loading what="this event" lead>
      <ShowHeroBlank showId={eventId} />
      <div className="mt-16 lg:mt-20">
        <Panel title="By section">
          <RowsBlank rows={3} />
        </Panel>
      </div>
    </Loading>
  );
};

const DidNotLoad = ({
  eventId,
  error,
  reload,
}: {
  eventId: string;
  error: string;
  reload(): unknown;
}) => (
  <Stage poster={<StagePoster showId={eventId} />}>
    <div>
      <Waiting what="this event" error={error} onRetry={reload} />
      <BackLink href={ROUTE.EVENTS} className="mt-4">
        All events
      </BackLink>
    </div>
  </Stage>
);

/** One sentence under the house, for the moments when its numbers alone do not say it. */
const Said = ({ sales: { show, now, money } }: { sales: Sales }) => {
  const { account, can } = useAccount();

  const sentenceFor = (): string | null => {
    switch (showState(show, now)) {
      case SHOW_STATE.SOLD_OUT:
        return `All ${formatCount(show.capacity)} places have an owner.`;
      case SHOW_STATE.ON_SALE:
      case SHOW_STATE.NEARLY_GONE:
      case SHOW_STATE.ALL_TAKEN:
        if (show.sold > 0 || !show.publishedAt) {
          return null;
        }
        return `On sale since ${formatWhen(onSaleSince(show.publishedAt, show.salesOpenAt), account.preferences)}, and no tickets sold yet. Share the link so people can find it.`;
      case SHOW_STATE.OVER: {
        const leaves = leavesFrom(show);
        const paidOut = money?.currency === PAYOUT_CURRENCY && money.yoursMinor > 0;
        return paidOut && can(PERMISSION.PAYOUT_READ) && leaves > now
          ? `The money can leave from ${payoutDay(leaves)}.`
          : null;
      }
      case SHOW_STATE.DRAFT:
      case SHOW_STATE.CANCELLED:
      case SHOW_STATE.STARTED:
      case SHOW_STATE.CLOSED:
      case SHOW_STATE.OPENS_LATER:
        return null;
    }
  };
  const sentence = sentenceFor();
  return sentence && <p className="mt-5 text-lg">{sentence}</p>;
};

const Heading = ({
  sales: { show, now },
  live,
  action,
}: {
  sales: Sales;
  live: ReactNode;
  action: ReactNode;
}) => {
  const { active, can } = useAccount();
  const path = `/${active.slug}/events/${show.id}`;
  return (
    <div>
      <Headline max={13}>{show.name}</Headline>
      <p className="mt-4 text-lg text-mute">
        {eventDays(show, show.venue.timezone, now)}, {show.venue.name}
      </p>
      <div className="mt-2 flex min-h-11 flex-wrap items-center gap-x-6">
        <ShowLabel show={show} now={now} />
        {live}
        {show.status !== EVENT_STATUS.DRAFT && (
          <>
            <ActionLink href={path}>
              <Open />
              Open its page
            </ActionLink>
            <CopyButton value={window.location.origin + path} label={`Copy link: ${show.name}`}>
              Copy link
            </CopyButton>
          </>
        )}
        {can(PERMISSION.SALE_OPERATE) && show.status === EVENT_STATUS.ON_SALE && (
          <ActionLink href={`${ROUTE.EVENTS}/${show.id}/box-office`}>
            <Ticket />
            Sell at the door
          </ActionLink>
        )}
        {can(PERMISSION.CATALOG_WRITE) && !show.isPass && (
          <ActionLink href={`${ROUTE.NEW_EVENT}?from=${show.id}`}>
            <Copy />
            Make a copy
          </ActionLink>
        )}
        {action}
      </div>
    </div>
  );
};

/** What stands between buyers and the seats: a time that has not come, a queue, or both. */
const AtTheDoor = ({
  sales: { show, now },
  change,
  onChanged,
}: {
  sales: Sales;
  change: ReturnType<typeof useWhichDates>['ask'];
  onChanged(): Promise<unknown>;
}) => {
  const { account, can } = useAccount();
  const { id, name, status, startsAt, salesOpenAt, waitingRoom, venue } = show;
  const clock = useServerClock(now, salesOpenAt !== null);
  const hasRoom = waitingRoom && Date.parse(now) < Date.parse(salesEndOf(show));
  const room = useAnswer(hasRoom ? roomQuestion(id) : null, { every: ROOM_MS });
  return (
    <>
      {status !== EVENT_STATUS.CLOSED && salesOpenAt && clock < Date.parse(salesOpenAt) && (
        <OpeningPanel
          name={name}
          opensAt={salesOpenAt}
          startsAt={startsAt}
          timezone={venue.timezone}
          waitingRoom={waitingRoom}
          joined={room.data?.joined ?? null}
          now={clock}
          mayChange={can(PERMISSION.CATALOG_WRITE)}
          hourCycle={account.preferences.hourCycle}
          onSave={(opening) => change((dates) => changeOpening(id, opening, dates)).then(onChanged)}
        />
      )}
      {hasRoom && <Room {...room} opensAt={salesOpenAt} now={clock} />}
    </>
  );
};

const Fairness = ({ eventId, selling }: { eventId: string; selling: boolean }) => {
  const {
    data: report,
    error,
    reload,
  } = useAnswer(fairnessQuestion(eventId), { every: selling && FAIRNESS_MS });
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

const Room = ({
  data: figures,
  error,
  reload,
  opensAt,
  now,
}: ReturnType<typeof useAnswer<RoomFigures | null>> & { opensAt: string | null; now: number }) => {
  if (figures) {
    return <RoomPanel figures={figures} opensAt={opensAt} now={now} />;
  }
  return (
    <Panel title="Waiting room">
      <Waiting what="the waiting room" error={error} onRetry={reload}>
        <p className="border-t border-line pt-5 text-lg">
          <Strokes w="60%" />
        </p>
      </Waiting>
    </Panel>
  );
};

/** `drafts`: so many go on sale together. */
const Draft = ({
  sales: { show, now },
  drafts,
  onPublished,
}: {
  sales: Sales;
  drafts: number;
  onPublished(): Promise<void>;
}) => {
  const { can } = useAccount();
  const router = useRouter();
  const { salesOpenAt } = show;
  const { timezone } = show.venue;
  const opensAt = salesOpenAt && Date.parse(now) < Date.parse(salesOpenAt) ? salesOpenAt : null;
  return (
    <section aria-label="Before it goes on sale">
      <p className="display text-[clamp(3rem,14vw,6.5rem)]">{formatCount(show.capacity)} places</p>
      <p className="mt-3 mb-6 text-xl font-bold">Not on sale yet</p>
      {can(PERMISSION.CATALOG_WRITE) && (
        <div className="flex flex-wrap items-center gap-x-7 gap-y-3">
          <ConfirmButton
            raised
            icon={<People />}
            {...putOnSale(
              show.name,
              opensAt && formatDateTime(opensAt, timezone),
              show.explore.state,
              drafts,
            )}
            keep="Not yet"
            onConfirm={() =>
              publishShow(show.id, undefined, drafts > 1 ? DATE_SCOPE.ALL_COMING : undefined).then(
                onPublished,
              )
            }
            says={onSale(show.name, opensAt && formatDayTime(opensAt, timezone))}
          >
            {drafts > 1 ? `Put ${formatCount(drafts)} dates on sale` : 'Put on sale'}
          </ConfirmButton>
          <ActionLink href={`${ROUTE.EVENTS}/${show.id}/edit`} aria-label={`Change ${show.name}`}>
            <Edit />
            Change
          </ActionLink>
          <ConfirmButton
            icon={<Trash />}
            label={`Delete ${show.name}`}
            title={`Delete ${show.name}?`}
            body={
              show.seriesId === null
                ? 'Buyers have never seen it. Its words and prices go with it, and so do greetings of its performers, which Undo does not bring back.'
                : 'Only this date goes. Buyers have never seen it, and the other dates stay as they are. This cannot be undone.'
            }
            keep="Keep it"
            danger
            onConfirm={() => deleteShow(show.id)}
            leave={() => router.replace('/dashboard/shows?when=draft')}
            says={draftDeleted(show.name, (before) => createShow(sameAgain(before)))}
          >
            Delete
          </ConfirmButton>
        </div>
      )}
    </section>
  );
};

/** What has just happened to this event, for whoever did it. The toast reads it out. */
const Outcome = ({
  news,
  show: { id, name, salesOpenAt, venue },
  opensLater,
}: {
  news: News;
  show: Sales['show'];
  opensLater: boolean;
}) => {
  const { active } = useAccount();
  const { way, ...told } = newsNotice(
    news,
    opensLater && salesOpenAt ? formatDayTime(salesOpenAt, venue.timezone) : null,
  );

  const wayOn = (on: NonNullable<typeof way>): ReactNode => {
    switch (on) {
      case NEXT_STEP.COPY_LINK:
        return (
          <CopyButton
            value={`${window.location.origin}/${active.slug}/events/${id}`}
            label={`Copy link: ${name}`}
          >
            {on}
          </CopyButton>
        );
      case NEXT_STEP.CHANGE_DATE:
      case NEXT_STEP.CHECK_EVENT:
        return <ActionLink href={`${ROUTE.EVENTS}/${id}/edit`}>{on}</ActionLink>;
    }
  };
  return <Notice {...told} action={way && wayOn(way)} />;
};

const TheOrders = ({
  eventId,
  data,
  error,
  reload,
}: { eventId: string } & ReturnType<typeof useAnswer<Orders | null>>) => {
  const first = data && firstSale(data.orders);
  return (
    <Panel
      title="Orders"
      aside={
        <ActionLink href={`${ROUTE.ORDERS}?eventId=${eventId}`}>
          All orders for this event
        </ActionLink>
      }
    >
      {(error || !data) && (
        <Waiting what="the orders" error={error} onRetry={reload}>
          <OrderRowsBlank ofOneShow rows={3} />
        </Waiting>
      )}
      {first && <p className="mb-4 text-lg">The {first}.</p>}
      {data?.orders.length === 0 && <NoOrdersYet />}
      {data && data.orders.length > 0 && <OrderRows ofOneShow orders={data.orders} />}
    </Panel>
  );
};
