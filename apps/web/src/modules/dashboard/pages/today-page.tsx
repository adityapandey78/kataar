'use client';
import type { ReactNode } from 'react';
import { EXPLORE_STATE, GROUP_EVENTS_BY, PERMISSION, SHOW_LIST } from '@kataar/shared';
import { Amount } from '@/common/components/amount';
import { CopyButton } from '@/common/components/copy-button';
import { CreateEvent } from '@/common/components/create-event';
import { Headline } from '@/common/components/headline';
import { HouseLine } from '@/common/components/house-line';
import { Open } from '@/common/components/icons';
import { NoOrdersYet, OrderRows, OrderRowsBlank } from '@/common/components/order-rows';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { NothingYet, Panel, Rows } from '@/common/components/panel';
import { ShowHeroBlank, Stage, StageSheet } from '@/common/components/show-hero';
import { ShowRow } from '@/common/components/show-row';
import { Strokes } from '@/common/components/strokes';
import { ActionLink } from '@/common/components/text-button';
import { Loading, LoadError } from '@/common/components/waiting';
import { ROLES } from '@/common/constants/roles';
import { plural } from '@/common/helpers/format';
import { firstSale } from '@/common/helpers/order-words';
import { sellingNow } from '@/common/helpers/show-state';
import { useAccount } from '@/common/hooks/use-account';
import { type Question, useAnswer } from '@/common/hooks/use-answer';
import {
  type Money,
  moneyQuestion,
  type Orders,
  ordersQuestion,
  type Show,
  type Shows,
  showsQuestion,
} from '@/common/services/sales';
import { teamQuestion } from '@/common/services/team';
import { NeedsYou } from '@/modules/dashboard/components/needs-you';
import { AlsoSelling, LeadSale } from '@/modules/dashboard/components/selling-now';

const ROWS = 5;
const MOST_SELLING = 3;

/** What moves while tickets are sold. */
const OFTEN_MS = 20_000;
/** What moves a few times a day. Coming back to the tab asks for it at once. */
const SELDOM_MS = 5 * 60_000;

/** One block's data, kept fresh while the page is looked at. A block that fails leaves the others standing. Null: this person may not ask for it, or nobody needs it. */
const useBlock = <T,>(what: string, question: Question<T> | null, every = SELDOM_MS) => {
  const { data, error, reload } = useAnswer(question, { every });
  return { what, data, error, reload };
};

export const TodayPage = () => {
  const { can } = useAccount();
  const readsOrders = can(PERMISSION.ORDER_READ);
  const upcoming = useBlock(
    'your next events',
    showsQuestion(SHOW_LIST.UPCOMING, { group: GROUP_EVENTS_BY.SERIES }),
    OFTEN_MS,
  );
  const orders = useBlock(
    'your latest orders',
    readsOrders ? ordersQuestion({ limit: ROWS }) : null,
    OFTEN_MS,
  );
  const money = useBlock('your money', readsOrders ? moneyQuestion : null);
  const refused = useBlock(
    'what needs you',
    readsOrders ? ordersQuestion({ refundRefused: 'true', limit: ROWS }) : null,
  );
  const drafts = useBlock(
    'what needs you',
    showsQuestion(SHOW_LIST.DRAFT, { group: GROUP_EVENTS_BY.SERIES }),
  );
  const team = useBlock('what needs you', can(PERMISSION.TEAM_MANAGE) ? teamQuestion : null);
  const over = useBlock(
    'your next events',
    upcoming.data?.shows.length === 0 ? showsQuestion(SHOW_LIST.OVER, { limit: 1 }) : null,
  );
  const failed = [upcoming, orders, money, refused, drafts, team, over].filter(
    ({ error }) => error,
  );

  const { shows, now } = upcoming.data ?? { shows: [], now: '' };
  const [lead, ...others] = sellingNow(shows, now).slice(0, MOST_SELLING);
  // With nothing ahead, only the drafts and the past tell a new store from a quiet one
  const known = [upcoming, ...(shows.length === 0 ? [drafts, over] : [])].every(isAnswered);
  const noneYet = [upcoming, drafts, over].every(({ data }) => data?.shows.length === 0);

  // Without events the store's address has the wide column to itself
  const alone = noneYet || isMissing(upcoming);

  if (!known) {
    return (
      <Page>
        <h1 className="sr-only">Today</h1>
        <Loading what={upcoming.what} lead>
          <ShowHeroBlank />
        </Loading>
      </Page>
    );
  }
  return (
    <Page showId={lead?.id}>
      <Top
        lead={lead}
        others={others}
        now={now}
        noneYet={noneYet}
        message={failed.length > 0 && <Failures blocks={failed} />}
      />
      {/* Whatever needs someone stands first, so the rest waits to hear whether there is any, and is not pushed down by it */}
      {[refused, drafts, team].every(isAnswered) && (
        <div
          className={`grid items-start gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_19rem] ${lead || noneYet ? 'mt-14 lg:mt-20' : ''}`}
        >
          <div className="grid min-w-0 gap-14">
            <NeedsYou
              upcoming={shows}
              now={drafts.data?.now ?? ''}
              refused={refused.data?.orders ?? []}
              drafts={can(PERMISSION.CATALOG_WRITE) ? (drafts.data?.shows ?? []) : []}
              invitations={team.data?.invitations ?? []}
            />
            {upcoming.data && !noneYet && <NextShows {...upcoming.data} />}
            {readsOrders && !noneYet && !isMissing(orders) && <LatestOrders data={orders.data} />}
            {alone && (
              <YourStore
                beingChecked={shows.some(({ explore }) => explore.state === EXPLORE_STATE.WAITING)}
              />
            )}
          </div>
          <div className="grid min-w-0 gap-14">
            {readsOrders && !noneYet && !isMissing(money) && <YoursAfterFees data={money.data} />}
            {!alone && (
              <YourStore
                beingChecked={shows.some(({ explore }) => explore.state === EXPLORE_STATE.WAITING)}
              />
            )}
          </div>
        </div>
      )}
    </Page>
  );
};

type Block = ReturnType<typeof useBlock<unknown>>;

const isAnswered = ({ data, error }: Block) => data !== undefined || error !== null;

/** It did not come, and says so at the top. Its panel would only say it again. */
const isMissing = ({ data, error }: Block) => !data && error !== null;

const LIST = new Intl.ListFormat('en-GB');

/** One message for everything that did not come: most often there is one reason for all of it. */
const Failures = ({ blocks }: { blocks: Block[] }) => {
  const parts = LIST.format(new Set(blocks.map(({ what }) => what)));
  return (
    <div className="mb-10">
      <LoadError
        onRetry={() => Promise.all(blocks.map(({ reload }) => reload()))}
      >{`${parts.charAt(0).toUpperCase()}${parts.slice(1)} did not load. ${blocks[0]!.error}`}</LoadError>
    </div>
  );
};

interface TopProps {
  lead: Show | undefined;
  others: Show[];
  now: string;
  noneYet: boolean;
  /** What did not load. */
  message: ReactNode;
}

const Top = ({ lead, others, now, noneYet, message }: TopProps) => {
  if (!lead && !noneYet) {
    return (
      <>
        <PageTitle>Today</PageTitle>
        {message}
      </>
    );
  }
  if (!lead) {
    return (
      <>
        {message}
        <FirstEvent />
      </>
    );
  }
  return (
    <>
      <h1 className="sr-only">Today</h1>
      {message}
      <LeadSale show={lead} now={now} />
      <AlsoSelling shows={others} />
    </>
  );
};

const EMPTY_HOUSE = { capacity: 120, sold: 0, held: 0, available: 120 };

/** The place of the first event, as it will look: a sheet to print, and a house with every place free. */
const FirstEvent = () => {
  const { can } = useAccount();
  const mayCreate = can(PERMISSION.CATALOG_WRITE);
  return (
    <Stage
      poster={<StageSheet />}
      house={
        <>
          <HouseLine show={EMPTY_HOUSE} most={120} className="mb-4 block h-11 lg:h-16" />
          <p className="text-mute">These are places. They stand up as you sell them.</p>
        </>
      }
    >
      <div>
        <Headline max={13}>No events yet</Headline>
        <p className="mt-4 max-w-xl text-lg text-mute">
          {mayCreate
            ? 'A name, a date, a venue and a price: then the first one can go on sale.'
            : 'They show up here once your team creates one.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-7 gap-y-3">
        {mayCreate && <CreateEvent />}
        {can(PERMISSION.TEAM_MANAGE) && (
          <ActionLink href="/dashboard/team">Invite your team</ActionLink>
        )}
      </div>
    </Stage>
  );
};

const NextShows = ({ shows, now }: Shows) => {
  const { active, can } = useAccount();
  return (
    <Panel title="Next events" aside={<ActionLink href="/dashboard/shows">All events</ActionLink>}>
      {shows.length === 0 && (
        <NothingYet
          title="Nothing coming up"
          action={can(PERMISSION.CATALOG_WRITE) && <CreateEvent />}
        >
          Every event is over or still a draft.
        </NothingYet>
      )}
      <Rows>
        {shows.slice(0, ROWS).map((show) => (
          <ShowRow key={show.id} show={show} now={now} />
        ))}
      </Rows>
      {active.permissions.length === 0 && (
        <p className="pt-4 text-mute">{`${ROLES[active.role].name}: ${ROLES[active.role].summary}`}</p>
      )}
    </Panel>
  );
};

const LatestOrders = ({ data }: { data: Orders | null | undefined }) => {
  const first = data && firstSale(data.orders);
  return (
    <Panel
      title="Latest orders"
      aside={<ActionLink href="/dashboard/orders">All orders</ActionLink>}
    >
      {!data && (
        <Loading what="your latest orders">
          <OrderRowsBlank rows={3} />
        </Loading>
      )}
      {first && <p className="mb-4 text-lg">Your {first}. Somebody is coming.</p>}
      {data?.orders.length === 0 && <NoOrdersYet />}
      {data && data.orders.length > 0 && <OrderRows orders={data.orders} />}
    </Panel>
  );
};

const YoursAfterFees = ({ data }: { data: Money | null | undefined }) => {
  return (
    <Panel title="Yours after fees">
      {!data && (
        <Loading what="your money">
          <p className="display mt-4 text-[3.75rem]">
            <Strokes w="3em" />
          </p>
          <p className="mt-2.5 mb-2">
            <Strokes w="12ch" />
          </p>
        </Loading>
      )}
      {data?.totals.length === 0 && (
        <NothingYet title="No money yet">It adds up here from the first paid ticket.</NothingYet>
      )}
      {data?.totals.map(({ currency, yoursMinor }) => (
        <div key={currency} className="mt-4 mb-2">
          <Amount minor={yoursMinor} currency={currency} max={3.75} />
          <p className="mt-2.5 text-mute">
            From {plural(data.shows.filter((show) => show.currency === currency).length, 'event')}
          </p>
        </div>
      ))}
      {data && data.totals.length > 0 && (
        <ActionLink href="/dashboard/money">See how it adds up</ActionLink>
      )}
    </Panel>
  );
};

const YourStore = ({ beingChecked }: { beingChecked: boolean }) => {
  const { active } = useAccount();
  const address = `${window.location.origin}/${active.slug}`;
  return (
    <Panel title="Your store">
      <p className="break-all text-mute">{address}</p>
      <div className="flex gap-6">
        <ActionLink href={`/${active.slug}`}>
          <Open />
          Open store
        </ActionLink>
        <CopyButton value={address} label="Copy link: your store">
          Copy link
        </CopyButton>
      </div>
      {beingChecked && (
        <p className="mt-3 text-mute">
          We are checking your store. It is on Explore within a working day, and your link works
          meanwhile.
        </p>
      )}
    </Panel>
  );
};
