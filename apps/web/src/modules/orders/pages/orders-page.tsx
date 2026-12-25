'use client';
import { useSearchParams } from 'next/navigation';
import { useEffect, useEffectEvent } from 'react';
import { PERMISSION } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { CopyButton } from '@/common/components/copy-button';
import { Empty } from '@/common/components/empty';
import { LongList } from '@/common/components/long-list';
import { NoAccess } from '@/common/components/no-access';
import { OrderRows, OrderRowsBlank } from '@/common/components/order-rows';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { TextButton } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { plural } from '@/common/helpers/format';
import { zoneOf } from '@/common/helpers/wall-clock';
import { useAccount } from '@/common/hooks/use-account';
import { REFRESH_MS, useAnswer } from '@/common/hooks/use-answer';
import { useList } from '@/common/hooks/use-list';
import { useScrolledPast } from '@/common/hooks/use-scrolled-past';
import { ordersQuestion, showNamesQuestion } from '@/common/services/sales';
import { OrderTools } from '@/modules/orders/components/order-tools';
import {
  countNew,
  type Filters,
  NO_FILTERS,
  nothingFound,
  ordersPath,
  readFilters,
  toQuery,
} from '@/modules/orders/helpers/order-filters';
import { orderListQuestion } from '@/modules/orders/services/orders-api';

/** Scrolled further than this, someone is reading rows that must not move. */
const SCROLLED_PX = 160;

/** Kept in the address without a trip to the server; read from there too, because typing answers late. */
const change = (part: Partial<Filters>) =>
  window.history.replaceState(
    null,
    '',
    ordersPath({ ...readFilters(new URLSearchParams(window.location.search)), ...part }),
  );

const clear = () => change(NO_FILTERS);

export const OrdersPage = () => {
  return useAccount().can(PERMISSION.ORDER_READ) ? <AllOrders /> : <NoAccess to="orders" />;
};

const AllOrders = () => {
  // As text, because the address gives a new object each time
  const address = useSearchParams().toString();
  const filters = readFilters(new URLSearchParams(address));
  const { q, eventId } = filters;
  const timeZone = zoneOf(useAccount().account.preferences);
  const { data: shows } = useAnswer(showNamesQuestion);

  const scrolled = useScrolledPast(SCROLLED_PX);
  const list = useList(orderListQuestion(filters, timeZone), {
    every: !q && !scrolled && REFRESH_MS,
  });
  const { pages, error, reload, outdated } = list;
  const orders = pages.flatMap((page) => page.orders);

  // Whoever is reading further down is told of new ones, and the rows stay where they are
  const reading = q !== null || scrolled || pages.length > 1 || list.next.error !== null;
  const newest = useAnswer(
    reading && !outdated ? ordersQuestion(toQuery(filters, timeZone)) : null,
    { every: REFRESH_MS },
  );
  const news = newest.data ? countNew(newest.data.orders, orders) : 0;
  const showNew = () => {
    window.scrollTo({ top: 0 });
    void reload();
  };
  const answered = pages[0];
  // Whoever scrolls back to the top themselves sees the new ones too, and not only when the rhythm comes round
  const leftTheRows = useEffectEvent(() => {
    if (!reading) {
      void reload();
    }
  });
  useEffect(() => {
    if (!scrolled) {
      return;
    }
    return () => leftTheRows();
  }, [scrolled]);

  return (
    <Page>
      <PageTitle>Orders</PageTitle>
      <OrderTools filters={filters} shows={shows ?? []} timeZone={timeZone} onChange={change} />
      <output className="sticky top-3 z-10 flex justify-center">
        {news > 0 && (
          <Button size={BUTTON_SIZE.SMALL} className="my-3" onClick={showNew}>
            {plural(news, 'new order')}
          </Button>
        )}
      </output>
      <output className="sr-only">{outdated && !error && 'Looking'}</output>
      {(error || !answered) && (
        <div className={error ? 'my-6' : ''}>
          <Waiting what="your orders" error={error} onRetry={reload} lead>
            <OrderRowsBlank rows={8} ofOneShow={eventId !== null} />
          </Waiting>
        </div>
      )}
      <LongList list={list} shown={orders.length} what="orders">
        <div
          aria-busy={outdated || undefined}
          className={`transition-opacity ${outdated ? 'opacity-40' : ''}`}
        >
          {answered && orders.length === 0 && (
            <div className="border-t border-line pt-10">
              <Nothing asked={answered.asked} />
            </div>
          )}
          {orders.length > 0 && <OrderRows orders={orders} ofOneShow={eventId !== null} />}
        </div>
      </LongList>
    </Page>
  );
};

const Nothing = ({ asked }: { asked: Filters }) => {
  const { active } = useAccount();
  const { filtered, line, title, text } = nothingFound(asked);
  const action = filtered ? (
    <TextButton onClick={clear}>{asked.q ? 'Clear search' : 'Show all orders'}</TextButton>
  ) : (
    <CopyButton value={`${window.location.origin}/${active.slug}`}>Copy your store link</CopyButton>
  );
  return (
    <Empty line={line} title={title} action={action}>
      {text}
    </Empty>
  );
};
