import { QUERY_FLAG } from '@kataar/shared';
import { EMPTY_REASON } from '@/common/constants/looks';
import { ORDER_FILTER } from '@/common/constants/order-filter';
import { ROUTE } from '@/common/constants/routes';
import { parseRange } from '@/common/helpers/calendar';
import { pathWithQuery } from '@/common/helpers/query-string';
import { dayRangeToIsoPeriod } from '@/common/helpers/wall-clock';
import type { DayRange } from '@/common/types/helpers';
import type { EmptyListText } from '@/modules/orders/types/helpers';

/** The words above the list. A refused refund is a kind of `refunding`, but the one that needs a person. */
export const STATUS_OPTIONS = [
  { value: null, name: 'All' },
  { value: ORDER_FILTER.SOLD, name: 'Sold' },
  { value: ORDER_FILTER.REFUNDING, name: 'Refund on its way' },
  { value: ORDER_FILTER.REFUNDED, name: 'Refunded' },
  { value: ORDER_FILTER.REFUND_REFUSED, name: 'Refund refused' },
  { value: ORDER_FILTER.CANCELLED, name: 'Cancelled' },
] as const;

/** The API searches from this many letters. */
const MIN_SEARCH_LENGTH = 2;

export const parseSearch = (typed: string | null): string | null => {
  const q = typed?.trim() ?? '';
  return q.length >= MIN_SEARCH_LENGTH ? q : null;
};

export interface OrderFilters {
  eventId: string | null;
  status: (typeof STATUS_OPTIONS)[number]['value'];
  q: string | null;
  /** Of the person who looks, and not of the event. */
  days: DayRange | null;
}

export const NO_FILTERS: OrderFilters = { eventId: null, status: null, q: null, days: null };

/** What the address asks for. Anything it may not ask for is left out, so a mistyped one shows every order. */
export const parseOrderFilters = (address: URLSearchParams): OrderFilters => {
  const status = address.get('status');
  return {
    eventId: address.get('eventId') || null,
    status: STATUS_OPTIONS.find(({ value }) => value !== null && value === status)?.value ?? null,
    q: parseSearch(address.get('q')),
    days: parseRange(address.get('from'), address.get('to')),
  };
};

export const ordersPath = ({ days, ...filters }: OrderFilters): string =>
  pathWithQuery(ROUTE.ORDERS, { ...filters, ...days });

export const toOrderQuery = ({ eventId, status, q, days }: OrderFilters, timeZone: string) => ({
  ...(days && dayRangeToIsoPeriod(days, timeZone)),
  eventId,
  q,
  status: status === ORDER_FILTER.REFUND_REFUSED ? null : status,
  refundRefused: status === ORDER_FILTER.REFUND_REFUSED ? QUERY_FLAG.TRUE : null,
});

export const countNewOrders = (newest: { id: string }[], shown: { id: string }[]): number => {
  const known = new Set(shown.map(({ id }) => id));
  return newest.filter(({ id }) => !known.has(id)).length;
};

/** Why the list is empty. To have no refused refund is good news, and to find nothing is not. */
export const emptyListText = ({ q, eventId, status, days }: OrderFilters): EmptyListText => {
  if (q) {
    return {
      isFiltered: true,
      reason: EMPTY_REASON.NO_MATCH,
      title: `Nothing for '${q}'`,
      text: 'An order number works here too.',
    };
  }
  const noMatch: EmptyListText = {
    isFiltered: true,
    reason: EMPTY_REASON.NO_MATCH,
    title: 'No orders like that',
    text: days ? 'Try other dates, another event or status.' : 'Try another event or status.',
  };
  switch (status) {
    case ORDER_FILTER.REFUND_REFUSED:
      return {
        isFiltered: true,
        reason: EMPTY_REASON.ALL_DONE,
        title: 'No refused refunds',
        text: 'Nothing here needs you.',
      };
    case ORDER_FILTER.REFUNDING:
      return { isFiltered: true, reason: EMPTY_REASON.ALL_DONE, title: 'No refunds on their way' };
    case ORDER_FILTER.SOLD:
    case ORDER_FILTER.REFUNDED:
    case ORDER_FILTER.CANCELLED:
      return noMatch;
    case null:
      if (eventId || days) {
        return noMatch;
      }
      return {
        isFiltered: false,
        reason: EMPTY_REASON.NOTHING_YET,
        title: 'No orders yet',
        text: 'The first one shows up here when a ticket is sold.',
      };
  }
};
