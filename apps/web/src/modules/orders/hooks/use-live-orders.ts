'use client';
import { useEffect, useEffectEvent } from 'react';
import { useApiList } from '@/common/hooks/use-api-list';
import { REFRESH_MS, useApiQuery } from '@/common/hooks/use-api-query';
import { useScrolledPast } from '@/common/hooks/use-scrolled-past';
import { ordersQuery } from '@/common/services/sales';
import {
  countNewOrders,
  type OrderFilters,
  toOrderQuery,
} from '@/modules/orders/helpers/order-filters';
import { orderListQuery } from '@/modules/orders/services/orders-api';

/** Scrolled further than this, someone is reading rows that must not move. */
const SCROLLED_PX = 160;

/** Whoever is reading further down is told how many are new, and the rows stay where they are. */
export const useLiveOrders = (filters: OrderFilters, timeZone: string) => {
  const isScrolled = useScrolledPast(SCROLLED_PX);
  const list = useApiList(orderListQuery(filters, timeZone), {
    refetchInterval: !filters.q && !isScrolled && REFRESH_MS,
  });
  const { pages, reload, isPreviousData, next } = list;
  const orders = pages.flatMap((page) => page.orders);

  const isReading = filters.q !== null || isScrolled || pages.length > 1 || next.error !== null;
  const newest = useApiQuery(
    isReading && !isPreviousData ? ordersQuery(toOrderQuery(filters, timeZone)) : null,
    { refetchInterval: REFRESH_MS },
  );
  const newOrderCount = newest.data ? countNewOrders(newest.data.orders, orders) : 0;

  // Whoever scrolls back to the top themselves sees the new ones too, and not only when the rhythm comes round
  const reloadUnlessReading = useEffectEvent(() => {
    if (!isReading) {
      void reload();
    }
  });
  useEffect(() => {
    if (!isScrolled) {
      return;
    }
    return () => reloadUnlessReading();
  }, [isScrolled]);

  return { list, orders, newOrderCount };
};
