'use client';
import { useSearchParams } from 'next/navigation';
import { PERMISSION } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { CopyButton } from '@/common/components/copy-button';
import { Empty } from '@/common/components/empty';
import { LongList } from '@/common/components/long-list';
import { NoAccess } from '@/common/components/no-access';
import { BlankOrderRows, OrderRows } from '@/common/components/order-rows';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { TextButton } from '@/common/components/text-button';
import { LoadingOrError } from '@/common/components/waiting';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { plural } from '@/common/helpers/format';
import { zoneOf } from '@/common/helpers/wall-clock';
import { useAccount } from '@/common/hooks/use-account';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { showNamesQuery } from '@/common/services/sales';
import { OrderFilterBar } from '@/modules/orders/components/order-filter-bar';
import {
  emptyListText,
  NO_FILTERS,
  type OrderFilters,
  ordersPath,
  parseOrderFilters,
} from '@/modules/orders/helpers/order-filters';
import { useLiveOrders } from '@/modules/orders/hooks/use-live-orders';

/** Kept in the address without a trip to the server; read from there too, because typing answers late. */
const changeFilters = (change: Partial<OrderFilters>) => {
  const current = parseOrderFilters(new URLSearchParams(window.location.search));
  window.history.replaceState(null, '', ordersPath({ ...current, ...change }));
};

export const OrdersPage = () => {
  return useAccount().can(PERMISSION.ORDER_READ) ? <AllOrders /> : <NoAccess to="orders" />;
};

const AllOrders = () => {
  // As text, because the address gives a new object each time
  const address = useSearchParams().toString();
  const filters = parseOrderFilters(new URLSearchParams(address));
  const timeZone = zoneOf(useAccount().account.preferences);
  const { data: shows } = useApiQuery(showNamesQuery);
  const { list, orders, newOrderCount } = useLiveOrders(filters, timeZone);
  const { pages, error, reload, isPreviousData } = list;
  const firstPage = pages[0];
  const isOfOneShow = filters.eventId !== null;
  const showNewOrders = () => {
    window.scrollTo({ top: 0 });
    void reload();
  };
  return (
    <Page>
      <PageTitle>Orders</PageTitle>
      <OrderFilterBar
        filters={filters}
        shows={shows ?? []}
        timeZone={timeZone}
        onChange={changeFilters}
      />
      <output className="sticky top-3 z-10 flex justify-center">
        {newOrderCount > 0 && (
          <Button size={BUTTON_SIZE.SMALL} className="my-3" onClick={showNewOrders}>
            {plural(newOrderCount, 'new order')}
          </Button>
        )}
      </output>
      <output className="sr-only">{isPreviousData && !error && 'Looking'}</output>
      {(error || !firstPage) && (
        <div className={error ? 'my-6' : ''}>
          <LoadingOrError what="your orders" error={error} onRetry={reload} isMain>
            <BlankOrderRows rows={8} ofOneShow={isOfOneShow} />
          </LoadingOrError>
        </div>
      )}
      <LongList list={list} shown={orders.length} what="orders">
        <div
          aria-busy={isPreviousData || undefined}
          className={`transition-opacity ${isPreviousData ? 'opacity-40' : ''}`}
        >
          {firstPage && orders.length === 0 && (
            <div className="border-t border-line pt-10">
              <NoOrders asked={firstPage.asked} />
            </div>
          )}
          {orders.length > 0 && <OrderRows orders={orders} ofOneShow={isOfOneShow} />}
        </div>
      </LongList>
    </Page>
  );
};

const NoOrders = ({ asked }: { asked: OrderFilters }) => {
  const { active } = useAccount();
  const { isFiltered, reason, title, text } = emptyListText(asked);
  const action = isFiltered ? (
    <TextButton onClick={() => changeFilters(NO_FILTERS)}>
      {asked.q ? 'Clear search' : 'Show all orders'}
    </TextButton>
  ) : (
    <CopyButton value={`${window.location.origin}/${active.slug}`}>Copy your store link</CopyButton>
  );
  return (
    <Empty reason={reason} title={title} action={action}>
      {text}
    </Empty>
  );
};
