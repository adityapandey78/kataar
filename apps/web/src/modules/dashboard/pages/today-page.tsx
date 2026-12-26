'use client';
import type { ReactNode } from 'react';
import { EXPLORE_STATE, PERMISSION } from '@kataar/shared';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { BlankShowHero } from '@/common/components/show-hero';
import { Loading } from '@/common/components/waiting';
import { findShowsOnSale } from '@/common/helpers/show-state';
import { useAccount } from '@/common/hooks/use-account';
import type { Show } from '@/common/types/services';
import { FailedBlocks } from '@/modules/dashboard/components/failed-blocks';
import { FirstEvent } from '@/modules/dashboard/components/first-event';
import { LatestOrders } from '@/modules/dashboard/components/latest-orders';
import { NeedsYou } from '@/modules/dashboard/components/needs-you';
import { NextShows } from '@/modules/dashboard/components/next-shows';
import { AlsoSelling, LeadSale } from '@/modules/dashboard/components/selling-now';
import { YourStore } from '@/modules/dashboard/components/your-store';
import { YoursAfterFees } from '@/modules/dashboard/components/yours-after-fees';
import { isAnswered, isMissing } from '@/modules/dashboard/helpers/blocks';
import { useToday } from '@/modules/dashboard/hooks/use-today';

const MOST_SELLING = 3;

export const TodayPage = () => {
  const today = useToday();
  const { upcoming, refusedRefunds, drafts, team, hasNoEvents } = today;
  if (!today.isReady) {
    return (
      <Page>
        <h1 className="sr-only">Today</h1>
        <Loading what={upcoming.what} isMain>
          <BlankShowHero />
        </Loading>
      </Page>
    );
  }
  const { shows, now } = upcoming.data ?? { shows: [], now: '' };
  const selling = findShowsOnSale(shows, now).slice(0, MOST_SELLING);
  const hasHero = selling.length > 0 || hasNoEvents;
  return (
    <Page showId={selling[0]?.id}>
      <Top selling={selling} now={now} hasNoEvents={hasNoEvents}>
        <FailedBlocks blocks={today.failedBlocks} />
      </Top>
      {/* Whatever needs someone stands first, so the rest waits to hear whether there is any, and is not pushed down by it */}
      {[refusedRefunds, drafts, team].every(isAnswered) && (
        <div
          className={`grid items-start gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_19rem] ${hasHero ? 'mt-14 lg:mt-20' : ''}`}
        >
          <Blocks today={today} />
        </div>
      )}
    </Page>
  );
};

/** `children`: what did not load. */
const Top = ({
  selling: [lead, ...others],
  now,
  hasNoEvents,
  children,
}: {
  selling: Show[];
  now: string;
  hasNoEvents: boolean;
  children: ReactNode;
}) => {
  if (lead) {
    return (
      <>
        <h1 className="sr-only">Today</h1>
        {children}
        <LeadSale show={lead} now={now} />
        <AlsoSelling shows={others} />
      </>
    );
  }
  if (hasNoEvents) {
    return (
      <>
        {children}
        <FirstEvent />
      </>
    );
  }
  return (
    <>
      <PageTitle>Today</PageTitle>
      {children}
    </>
  );
};

const Blocks = ({ today }: { today: ReturnType<typeof useToday> }) => {
  const { can } = useAccount();
  const { upcoming, orders, money, refusedRefunds, drafts, team, hasNoEvents } = today;
  const shows = upcoming.data?.shows ?? [];
  const showsSales = can(PERMISSION.ORDER_READ) && !hasNoEvents;
  // Without events the store's address has the wide column to itself
  const isStoreInWideColumn = hasNoEvents || isMissing(upcoming);
  const yourStore = (
    <YourStore
      isBeingChecked={shows.some(({ explore }) => explore.state === EXPLORE_STATE.WAITING)}
    />
  );
  return (
    <>
      <div className="grid min-w-0 gap-14">
        <NeedsYou
          upcoming={shows}
          now={drafts.data?.now ?? ''}
          ordersWithRefusedRefund={refusedRefunds.data?.orders ?? []}
          drafts={can(PERMISSION.CATALOG_WRITE) ? (drafts.data?.shows ?? []) : []}
          invitations={team.data?.invitations ?? []}
        />
        {upcoming.data && !hasNoEvents && <NextShows {...upcoming.data} />}
        {showsSales && !isMissing(orders) && <LatestOrders orders={orders.data?.orders} />}
        {isStoreInWideColumn && yourStore}
      </div>
      <div className="grid min-w-0 gap-14">
        {showsSales && !isMissing(money) && <YoursAfterFees money={money.data} />}
        {!isStoreInWideColumn && yourStore}
      </div>
    </>
  );
};
