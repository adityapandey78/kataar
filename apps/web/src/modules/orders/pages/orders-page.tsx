'use client';
import { useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { Button } from '@/common/components/button';
import { MoreButton } from '@/common/components/more-button';
import { NoAccess } from '@/common/components/no-access';
import { OrderRows } from '@/common/components/order-rows';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { TextButton } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { plural } from '@/common/helpers/format';
import { useAccount } from '@/common/hooks/use-account';
import { useLoaded } from '@/common/hooks/use-loaded';
import { usePages } from '@/common/hooks/use-pages';
import { useRefresh } from '@/common/hooks/use-refresh';
import { fetchOrders } from '@/common/services/sales';
import { OrderTools } from '@/modules/orders/components/order-tools';
import { countNew, type Filters, ordersPath, readFilters, toQuery } from '@/modules/orders/helpers/order-filters';
import { fetchSoldShows } from '@/modules/orders/services/orders-api';

/** Scrolled further than this, someone is reading rows that must not move. */
const SCROLLED_PX = 160;

/** Kept in the address without a trip to the server; read from there too, because typing answers late. */
const change = (part: Partial<Filters>) => window.history.replaceState(null, '', ordersPath({ ...readFilters(new URLSearchParams(window.location.search)), ...part }));

const clear = () => change({ q: null, eventId: null, status: null });

export function OrdersPage() {
  return useAccount().can('order.read') ? <AllOrders /> : <NoAccess to="orders" />;
}

function AllOrders() {
  // As text, because the address gives a new object each time
  const address = useSearchParams().toString();
  const { q, eventId, status } = readFilters(new URLSearchParams(address));
  const { data: shows } = useLoaded(fetchSoldShows);

  // The answer remembers its question, so an old empty list is never blamed on new words
  const fetchPage = useCallback((cursor: string | null) => fetchOrders({ ...toQuery({ q, eventId, status }), cursor }).then((page) => ({ ...page, q, filtered: Boolean(q || eventId || status) })), [q, eventId, status]);
  const { pages, error, reload, outdated, hasMore, more, busy, moreError } = usePages(fetchPage);
  const orders = pages.flatMap((page) => page.orders);

  const [waiting, setWaiting] = useState({ of: fetchPage, count: 0 });
  const check = async () => {
    if (outdated) return;
    if (!q && pages.length <= 1 && window.scrollY < SCROLLED_PX) return reload();
    const newest = await fetchPage(null).catch(() => null); // the list on screen is still good
    if (newest) setWaiting({ of: fetchPage, count: countNew(newest.orders, orders) });
  };
  useRefresh(() => void check());
  const showNew = () => {
    setWaiting({ of: fetchPage, count: 0 });
    window.scrollTo({ top: 0 });
    void reload();
  };
  const news = waiting.of === fetchPage ? waiting.count : 0;
  const answered = pages[0];

  return (
    <Page>
      <PageTitle>Orders</PageTitle>
      <OrderTools filters={{ q, eventId, status }} shows={shows ?? []} onChange={change} />
      <output className="sticky top-3 z-10 flex justify-center">
        {news > 0 && (
          <Button size="small" className="my-3" onClick={showNew}>
            {plural(news, 'new order')}
          </Button>
        )}
      </output>
      {(error || !answered) && <Waiting error={error} onRetry={reload} />}
      <div aria-busy={outdated || undefined} className={`transition-opacity ${outdated ? 'opacity-50' : ''}`}>
        {answered && orders.length === 0 && (
          <div className="border-t border-line py-10">
            <p className="text-xl">{emptyLine(answered)}</p>
            {answered.filtered && <TextButton onClick={clear}>Clear</TextButton>}
          </div>
        )}
        {orders.length > 0 && <OrderRows orders={orders} ofOneShow={eventId !== null} />}
      </div>
      <MoreButton shown={hasMore} busy={busy} error={moreError} onMore={more} />
    </Page>
  );
}

function emptyLine({ q, filtered }: { q: string | null; filtered: boolean }): string {
  if (q) return `Nothing for '${q}'.`;
  return filtered ? 'No orders like that.' : 'No orders yet. They appear here the moment a ticket is sold.';
}
