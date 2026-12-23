'use client';
import { Amount } from '@/common/components/amount';
import { ButtonLink } from '@/common/components/button';
import { CopyButton } from '@/common/components/copy-button';
import { LoadError, Waiting } from '@/common/components/waiting';
import { OrderRows } from '@/common/components/order-rows';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { Panel, Rows } from '@/common/components/panel';
import { ShowRow } from '@/common/components/show-row';
import { ActionLink } from '@/common/components/text-button';
import { ROLES } from '@/common/constants/roles';
import { plural } from '@/common/helpers/format';
import { sellingNow } from '@/common/helpers/show-state';
import { useAccount } from '@/common/hooks/use-account';
import { useLoaded } from '@/common/hooks/use-loaded';
import { useRefresh } from '@/common/hooks/use-refresh';
import { fetchMoney, fetchOrders, fetchShows } from '@/common/services/sales';
import { fetchTeam } from '@/common/services/team';
import { NeedsYou } from '@/modules/dashboard/components/needs-you';
import { AlsoSelling, LeadSale } from '@/modules/dashboard/components/selling-now';

const ROWS = 5;
const MOST_SELLING = 3;

const upcomingShows = () => fetchShows('upcoming');
const draftShows = () => fetchShows('draft');
const lastOver = () => fetchShows('over', { limit: 1 });
const latestOrders = () => fetchOrders({ limit: ROWS });
const refusedRefunds = () => fetchOrders({ refundRefused: 'true', limit: ROWS });
/** Stands in for a question this person may not ask. */
const nothing = () => Promise.resolve(null);

/** One block's data, kept fresh while the page is looked at. A block that fails leaves the others standing. */
function useBlock<T>(load: () => Promise<T>) {
  const block = useLoaded(load);
  useRefresh(block.reload);
  return block;
}

export function TodayPage() {
  const { can } = useAccount();
  const upcoming = useBlock(upcomingShows);
  const drafts = useBlock(draftShows);
  const over = useBlock(lastOver);
  const refused = useBlock(can('order.read') ? refusedRefunds : nothing);
  const team = useBlock(can('team.manage') ? fetchTeam : nothing);
  const waiting = [refused, team, drafts].find(({ error }) => error);

  const { shows, now } = upcoming.data ?? { shows: [], now: '' };
  const [lead, ...others] = sellingNow(shows, now).slice(0, MOST_SELLING);

  return (
    <Page showId={lead?.id}>
      {lead ? (
        <>
          <h1 className="sr-only">Today</h1>
          <LeadSale show={lead} />
          <AlsoSelling shows={others} />
        </>
      ) : (
        <PageTitle>Today</PageTitle>
      )}
      <div className={`grid items-start gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_19rem] ${lead ? 'mt-14 lg:mt-20' : ''}`}>
        <div className="grid min-w-0 gap-14">
          {waiting?.error && <LoadError onRetry={waiting.reload}>{waiting.error}</LoadError>}
          <NeedsYou refused={refused.data?.orders ?? []} drafts={can('catalog.write') ? (drafts.data?.shows ?? []) : []} invitations={team.data?.invitations ?? []} />
          <NextShows upcoming={upcoming} noneYet={drafts.data?.shows.length === 0 && over.data?.shows.length === 0} />
          {can('order.read') && <LatestOrders />}
        </div>
        <div className="grid min-w-0 gap-14">
          {can('order.read') && <YoursAfterFees />}
          <YourStore />
        </div>
      </div>
    </Page>
  );
}

function NextShows({ upcoming: { data, error, reload }, noneYet }: { upcoming: ReturnType<typeof useBlock<Awaited<ReturnType<typeof upcomingShows>>>>; noneYet: boolean }) {
  const { active } = useAccount();
  return (
    <Panel title="Next events" aside={<ActionLink href="/dashboard/shows">All events</ActionLink>}>
      {(error || !data) && <Waiting error={error} onRetry={reload} />}
      {data?.shows.length === 0 && (
        <div className="border-t border-line pt-5">
          {noneYet ? <FirstEvent /> : <p className="text-lg">Nothing coming up.</p>}
        </div>
      )}
      <Rows>{data?.shows.slice(0, ROWS).map((show) => <ShowRow key={show.id} show={show} now={data.now} />)}</Rows>
      {active.permissions.length === 0 && <p className="pt-4 text-mute">{`${ROLES[active.role].name}: ${ROLES[active.role].summary}`}</p>}
    </Panel>
  );
}

function FirstEvent() {
  const { can } = useAccount();
  const mayCreate = can('catalog.write');
  return (
    <>
      <p className="max-w-xl text-lg">
        <strong className="block text-2xl tracking-[-0.02em]">No events yet.</strong>
        <span className="mt-1 block text-mute">{mayCreate ? 'Create the first one and it can be on sale in a few minutes.' : 'They appear here once your team creates one.'}</span>
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-x-7 gap-y-3">
        {mayCreate && <ButtonLink href="/dashboard/shows/new">Create event</ButtonLink>}
        {can('team.manage') && <ActionLink href="/dashboard/team">Invite your team</ActionLink>}
      </div>
    </>
  );
}

function LatestOrders() {
  const { data, error, reload } = useBlock(latestOrders);
  return (
    <Panel title="Latest orders" aside={<ActionLink href="/dashboard/orders">All orders</ActionLink>}>
      {(error || !data) && <Waiting error={error} onRetry={reload} />}
      {data?.orders.length === 0 && <p className="border-t border-line pt-5 text-lg text-mute">No orders yet. They appear here the moment a ticket is sold.</p>}
      {data && data.orders.length > 0 && <OrderRows orders={data.orders} />}
    </Panel>
  );
}

function YoursAfterFees() {
  const { data, error, reload } = useBlock(fetchMoney);
  return (
    <Panel title="Yours after fees">
      {(error || !data) && <Waiting error={error} onRetry={reload} />}
      {data?.totals.length === 0 && <p className="text-mute">No money yet. The first paid ticket starts it.</p>}
      {data?.totals.map(({ currency, yoursMinor }) => (
        <div key={currency} className="mt-4 mb-2">
          <Amount minor={yoursMinor} currency={currency} max={3.75} />
          <p className="mt-2.5 text-mute">From {plural(data.shows.filter((show) => show.currency === currency).length, 'event')}</p>
        </div>
      ))}
      {data && data.totals.length > 0 && <ActionLink href="/dashboard/money">See how it adds up</ActionLink>}
    </Panel>
  );
}

function YourStore() {
  const { active } = useAccount();
  const address = `${window.location.origin}/${active.slug}`;
  return (
    <Panel title="Your store">
      <p className="break-all text-mute">{address}</p>
      <div className="flex gap-6">
        <ActionLink href={`/${active.slug}`}>Open store</ActionLink>
        <CopyButton value={address} label="Copy the link of your store">
          Copy link
        </CopyButton>
      </div>
    </Panel>
  );
}
