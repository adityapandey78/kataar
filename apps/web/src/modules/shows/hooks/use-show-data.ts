'use client';
import { EXPLORE_STATE, PERMISSION } from '@kataar/shared';
import { SHOW_STATE } from '@/common/constants/show-state';
import { formatDay } from '@/common/helpers/format';
import { hasEnded, showState } from '@/common/helpers/show-state';
import { useAccount } from '@/common/hooks/use-account';
import { REFRESH_MS, useApiQuery } from '@/common/hooks/use-api-query';
import { ordersQuery, salesQuery } from '@/common/services/sales';
import type { Sales } from '@/common/types/services';
import { findComingDates } from '@/modules/shows/helpers/coming-dates';
import { useSeriesScope } from '@/modules/shows/hooks/use-series-scope';
import { datesQuery, fetchDates, placeQuery } from '@/modules/shows/services/shows-api';

const ORDERS_SHOWN = 10;

export const useShowData = (eventId: string) => {
  const { can } = useAccount();
  // The panels of the page begin their forms with it
  const salesAnswer = useApiQuery(salesQuery(eventId), {
    skipCache: true,
    refetchInterval: (known) => isSelling(known) && REFRESH_MS,
  });
  const sales = salesAnswer.data;
  const whileSelling = { refetchInterval: isSelling(sales) && REFRESH_MS };
  const orders = useApiQuery(
    can(PERMISSION.ORDER_READ) ? ordersQuery({ eventId, limit: ORDERS_SHOWN }) : null,
    whileSelling,
  );
  const isOnExplore = isSelling(sales) && sales?.show.explore.state === EXPLORE_STATE.SHOWN;
  // The shelves are up to some seconds old, so what was just saved may not show in the first answer
  const place = useApiQuery(isOnExplore ? placeQuery(eventId) : null, whileSelling);
  const isInSeries = Boolean(sales?.show.seriesId);
  const dates = useApiQuery(isInSeries ? datesQuery(eventId) : null, {
    ...whileSelling,
    keepPrevious: true,
  });

  const upcomingDates = sales && dates.data ? findComingDates(sales.show, dates.data) : [];
  const countUpcomingDates = async () =>
    sales ? findComingDates(sales.show, await fetchDates(eventId)).length : 0;
  const seriesScope = useSeriesScope(
    sales ? formatDay(sales.show.startsAt, sales.show.venue.timezone) : '',
    isInSeries && !dates.data ? countUpcomingDates : upcomingDates.length,
  );
  return {
    sales,
    error: salesAnswer.error,
    reloadSales: salesAnswer.reload,
    orders,
    place: place.data ?? null,
    dates: dates.data,
    upcomingDates,
    seriesScope,
    reloadAll: () => Promise.all([salesAnswer.reload(), place.reload(), dates.reload()]),
  };
};

const isSelling = (sales: Sales | null | undefined) => {
  if (!sales) {
    return false;
  }
  const state = showState(sales.show, sales.now);
  return state !== SHOW_STATE.DRAFT && !hasEnded(state);
};

export const useShowStatus = (sales: Sales) => {
  const { can } = useAccount();
  const { show, now } = sales;
  const state = showState(show, now);
  const isStopped = show.stoppedBecause !== null;
  const canWrite = can(PERMISSION.CATALOG_WRITE);
  // Sales can go on until the end, so an event on sale may have begun days ago
  const hasBegun = Date.parse(show.startsAt) <= Date.parse(now);
  return {
    state,
    isDraft: state === SHOW_STATE.DRAFT,
    isSelling: isSelling(sales),
    hasEnded: hasEnded(state),
    isStopped,
    hasBegun,
    canWrite,
    // Everybody has been told that it is off, and the API changes nothing about it any more
    mayChange: canWrite && state !== SHOW_STATE.CANCELLED,
    // From then on buyers can ask for their money, so it takes who may give it back
    mayMove:
      isSelling(sales) &&
      !hasBegun &&
      !show.isPass &&
      show.cancelledAt === null &&
      !isStopped &&
      canWrite &&
      can(PERMISSION.ORDER_REFUND),
  };
};
