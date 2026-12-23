'use client';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { CopyButton } from '@/common/components/copy-button';
import { Headline } from '@/common/components/headline';
import { Notice } from '@/common/components/notice';
import { OrderRows } from '@/common/components/order-rows';
import { Page } from '@/common/components/page';
import { PageStatus } from '@/common/components/page-status';
import { PageTitle } from '@/common/components/page-title';
import { Panel } from '@/common/components/panel';
import { ReceiptPaper } from '@/common/components/receipt';
import { ShowHero } from '@/common/components/show-hero';
import { ShowLabel } from '@/common/components/show-label';
import { ActionLink, ConfirmButton } from '@/common/components/text-button';
import { LoadError, Waiting } from '@/common/components/waiting';
import { formatCount, formatDateTime, formatDayTime, plural } from '@/common/helpers/format';
import { showState } from '@/common/helpers/show-state';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { useLoaded } from '@/common/hooks/use-loaded';
import { useRefresh } from '@/common/hooks/use-refresh';
import { useServerClock } from '@/common/hooks/use-server-time';
import { orNull } from '@/common/services/api';
import { fetchOrders, fetchSales, type Orders, type Sales } from '@/common/services/sales';
import { AboutPanel } from '@/modules/shows/components/about-panel';
import { LiveMark } from '@/modules/shows/components/live-mark';
import { OpeningPanel } from '@/modules/shows/components/opening-panel';
import { RoomPanel } from '@/modules/shows/components/room-panel';
import { SalesSwitch } from '@/modules/shows/components/sales-switch';
import { SectionLines } from '@/modules/shows/components/section-sales';
import { putOnSale } from '@/modules/shows/constants/put-on-sale';
import { forget, type News, newsOf } from '@/modules/shows/helpers/news';
import { changeDescription, changeOpening, fetchRoom, publishShow } from '@/modules/shows/services/shows-api';

/** Sales open with the event, or later. Both are written the same way, so they compare as they are. */
const onSaleSince = (publishedAt: string, salesOpenAt: string | null) => (salesOpenAt && salesOpenAt > publishedAt ? salesOpenAt : publishedAt);

/** The queue moves faster than sales do. */
const ROOM_MS = 3_000;

export function ShowPage({ eventId }: { eventId: string }) {
  const { account, active, can } = useAccount();
  const mayReadOrders = can('order.read');
  const { data: sales, error, reload } = useLoaded(useCallback(() => orNull(fetchSales(eventId)), [eventId]));
  const orders = useLoaded(useCallback(() => (mayReadOrders ? fetchOrders({ eventId, limit: 10 }) : Promise.resolve(null)), [mayReadOrders, eventId]));
  const { reload: reloadOrders } = orders;
  const state = sales && showState(sales.show, sales.now);
  const selling = Boolean(state && state !== 'draft' && state !== 'over');
  const [news, setNews] = useState(() => newsOf(eventId));
  useEffect(() => forget, []);
  const refresh = useCallback(() => {
    void reload();
    void reloadOrders();
  }, [reload, reloadOrders]);
  useRefresh(refresh, { running: selling });

  if (sales === null) {
    return (
      <Page>
        <PageTitle>Nothing here</PageTitle>
        <p className="mb-4 text-lg">We could not find this event.</p>
        <ActionLink href="/dashboard/shows">All events</ActionLink>
      </Page>
    );
  }
  if (!sales) return <PageStatus error={error} />;

  const { show } = sales;
  const draft = state === 'draft';
  return (
    <Page showId={show.id}>
      {error && (
        <div className="mb-8">
          <LoadError onRetry={reload}>{error}</LoadError>
        </div>
      )}
      {/* The answer may have been lost on the way, and the event be on sale after all */}
      {news && (draft || news.kind !== 'not_on_sale') && (
        <div className="mb-8">
          <Outcome news={news} opensLater={state === 'opens_later'} name={show.name} path={`/${active.slug}/events/${show.id}`} />
        </div>
      )}
      <ShowHero
        show={show}
        selling={selling}
        heading={
          <Heading
            sales={sales}
            live={selling && <LiveMark slug={active.slug} eventId={show.id} onRing={refresh} />}
            action={state !== 'over' && can('catalog.write') && (
                <SalesSwitch
                  show={show}
                  onChanged={() => {
                    setNews(null);
                    return reload();
                  }}
                />
              )}
          />
        }
        instead={draft ? <Draft
              sales={sales}
              onPublished={async () => {
                setNews({ kind: 'on_sale' });
                await reload();
              }}
            /> : undefined}
      />
      {selling && state !== 'started' && state !== 'closed' && state !== 'opens_later' && show.sold === 0 && show.publishedAt && <p className="mt-5 text-lg">On sale since {formatWhen(onSaleSince(show.publishedAt, show.salesOpenAt), account.preferences)}. No tickets sold yet.</p>}
      <div className="mt-16 grid items-start gap-x-16 gap-y-14 lg:mt-20 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-14">
          {selling && <AtTheDoor sales={sales} onChanged={reload} />}
          <Panel title="By section">
            <SectionLines sections={sales.sections} />
          </Panel>
          {!draft && <AboutPanel text={sales.description} mayChange={can('catalog.write')} onSave={(words) => changeDescription(show.id, words).then(reload)} />}
          {!draft && mayReadOrders && <TheOrders eventId={show.id} {...orders} />}
        </div>
        <div className="grid min-w-0 gap-12">
          {!draft && sales.money && <ReceiptPaper receipt={sales.money} title="This event" />}
          <p className="text-mute">
            Up to {plural(sales.maxTicketsPerHold, 'ticket')} each. Seats are held for {plural(Math.round(sales.holdTtlSeconds / 60), 'minute')}.
          </p>
        </div>
      </div>
    </Page>
  );
}

function Heading({ sales: { show, now }, live, action }: { sales: Sales; live: ReactNode; action: ReactNode }) {
  const { active } = useAccount();
  const path = `/${active.slug}/events/${show.id}`;
  return (
    <div>
      <Headline max={13}>{show.name}</Headline>
      <p className="mt-4 text-lg text-mute">
        {formatDayTime(show.startsAt, show.venue.timezone)}, {show.venue.name}
      </p>
      <div className="mt-2 flex min-h-11 flex-wrap items-center gap-x-6">
        <ShowLabel show={show} now={now} />
        {live}
        {show.status !== 'draft' && (
          <>
            <ActionLink href={path}>Open its page</ActionLink>
            <CopyButton value={window.location.origin + path} label={`Copy the link of ${show.name}`}>
              Copy link
            </CopyButton>
          </>
        )}
        {action}
      </div>
    </div>
  );
}

/** What stands between buyers and the seats: a time that has not come, a queue, or both. */
function AtTheDoor({ sales: { show, now }, onChanged }: { sales: Sales; onChanged(): Promise<unknown> }) {
  const { account, can } = useAccount();
  const { id, status, startsAt, salesOpenAt, waitingRoom, venue } = show;
  const clock = useServerClock(now, salesOpenAt !== null);
  return (
    <>
      {status !== 'closed' && salesOpenAt && clock < Date.parse(salesOpenAt) && (
        <OpeningPanel
          opensAt={salesOpenAt}
          startsAt={startsAt}
          timezone={venue.timezone}
          waitingRoom={waitingRoom}
          now={clock}
          mayChange={can('catalog.write')}
          hourCycle={account.preferences.hourCycle}
          onSave={(change) => changeOpening(id, change).then(onChanged)}
        />
      )}
      {waitingRoom && Date.parse(now) < Date.parse(startsAt) && <Room eventId={id} opensAt={salesOpenAt} now={clock} />}
    </>
  );
}

function Room({ eventId, opensAt, now }: { eventId: string; opensAt: string | null; now: number }) {
  const { data: figures, error, reload } = useLoaded(useCallback(() => fetchRoom(eventId), [eventId]));
  useRefresh(reload, { every: ROOM_MS });
  if (figures) return <RoomPanel figures={figures} opensAt={opensAt} now={now} />;
  return (
    <Panel title="Waiting room">
      <Waiting error={error} onRetry={reload} />
    </Panel>
  );
}

function Draft({ sales: { show, now }, onPublished }: { sales: Sales; onPublished(): Promise<void> }) {
  const { can } = useAccount();
  const { salesOpenAt } = show;
  const opening = salesOpenAt && Date.parse(now) < Date.parse(salesOpenAt) ? formatDateTime(salesOpenAt, show.venue.timezone) : null;
  return (
    <section aria-label="Before it goes on sale">
      <p className="display text-[clamp(3rem,14vw,6.5rem)]">{formatCount(show.capacity)} places</p>
      <p className="mt-3 mb-6 text-xl font-bold">Not on sale yet</p>
      {can('catalog.write') && (
        <div className="flex flex-wrap items-center gap-x-7 gap-y-3">
          <ConfirmButton
            raised
            {...putOnSale(show.name, opening)}
            keep="Not yet"
            onConfirm={() => publishShow(show.id).then(onPublished)}
          >
            Put on sale
          </ConfirmButton>
          <ActionLink href={`/dashboard/shows/${show.id}/edit`} aria-label={`Change ${show.name}`}>
            Change
          </ActionLink>
        </div>
      )}
    </section>
  );
}

/** What has just happened to this event, for whoever did it. */
function Outcome({ news, opensLater, name, path }: { news: News; opensLater: boolean; name: string; path: string }) {
  if (news.kind === 'not_on_sale') return <Notice error>It is saved, but not on sale yet: {news.message}</Notice>;
  return (
    <output className="flex flex-wrap items-center gap-x-6 border-l-4 border-ink pl-4 text-lg font-bold">
      <span className="py-2">{news.kind === 'on_sale' && opensLater ? 'Buyers can see it now. Sales open by themselves.' : OUTCOMES[news.kind]}</span>
      {news.kind === 'on_sale' && (
        <CopyButton value={window.location.origin + path} label={`Copy the link of ${name}`}>
          Copy link
        </CopyButton>
      )}
    </output>
  );
}

const OUTCOMES: Readonly<Record<Exclude<News['kind'], 'not_on_sale'>, string>> = {
  draft: 'Saved as a draft. Buyers cannot see it.',
  changed: 'Saved. Buyers cannot see it yet.',
  on_sale: 'It is on sale.',
};

function TheOrders({ eventId, data, error, reload }: { eventId: string } & ReturnType<typeof useLoaded<Orders | null>>) {
  return (
    <Panel title="Orders" aside={<ActionLink href={`/dashboard/orders?eventId=${eventId}`}>All orders for this event</ActionLink>}>
      {(error || !data) && <Waiting error={error} onRetry={reload} />}
      {data?.orders.length === 0 && <p className="border-t border-line pt-5 text-lg text-mute">No orders yet. They appear here the moment a ticket is sold.</p>}
      {data && data.orders.length > 0 && <OrderRows ofOneShow orders={data.orders} />}
    </Panel>
  );
}
