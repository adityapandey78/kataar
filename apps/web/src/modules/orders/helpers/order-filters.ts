import { QUERY_FLAG } from '@kataar/shared';
import { EMPTY_REASON } from '@/common/constants/looks';
import { type DayRange, readRange } from '@/common/helpers/calendar';
import { momentsOf } from '@/common/helpers/wall-clock';
import { ORDER_FILTER } from '@/modules/orders/constants/order-filter';

/** The words above the list. A refused refund is a kind of `refunding`, but the one that needs a person. */
export const STATUS_FILTERS = [
  { value: null, name: 'All' },
  { value: ORDER_FILTER.SOLD, name: 'Sold' },
  { value: ORDER_FILTER.REFUNDING, name: 'Refund on its way' },
  { value: ORDER_FILTER.REFUNDED, name: 'Refunded' },
  { value: ORDER_FILTER.REFUND_REFUSED, name: 'Refund refused' },
  { value: ORDER_FILTER.CANCELLED, name: 'Cancelled' },
] as const;

/** The API searches from this many letters. */
const SHORTEST_SEARCH = 2;

/** What is searched for, or null while it is too short to be a search. */
export const searchOf = (typed: string | null): string | null => {
  const q = typed?.trim() ?? '';
  return q.length >= SHORTEST_SEARCH ? q : null;
};

export interface Filters {
  eventId: string | null;
  status: (typeof STATUS_FILTERS)[number]['value'];
  q: string | null;
  /** Of the person who looks, and not of the event. */
  days: DayRange | null;
}

export const NO_FILTERS: Filters = { eventId: null, status: null, q: null, days: null };

/** What the address asks for. Anything it may not ask for is left out, so a mistyped one shows every order. */
export const readFilters = (address: URLSearchParams): Filters => {
  return {
    eventId: address.get('eventId') || null,
    status:
      STATUS_FILTERS.find(({ value }) => value !== null && value === address.get('status'))
        ?.value ?? null,
    q: searchOf(address.get('q')),
    days: readRange(address.get('from'), address.get('to')),
  };
};

export const ordersPath = ({ days, ...filters }: Filters): string => {
  const query = new URLSearchParams(
    Object.entries({ ...filters, ...days }).filter((entry): entry is [string, string] =>
      Boolean(entry[1]),
    ),
  ).toString();
  return `/dashboard/orders${query && `?${query}`}`;
};

export const toQuery = ({ eventId, status, q, days }: Filters, timeZone: string) => ({
  ...(days && momentsOf(days, timeZone)),
  eventId,
  q,
  status: status === ORDER_FILTER.REFUND_REFUSED ? null : status,
  refundRefused: status === ORDER_FILTER.REFUND_REFUSED ? QUERY_FLAG.TRUE : null,
});

/** How many of the newest orders someone has not been shown. */
export const countNew = (newest: { id: string }[], shown: { id: string }[]): number => {
  const known = new Set(shown.map(({ id }) => id));
  return newest.filter(({ id }) => !known.has(id)).length;
};

interface Nothing {
  filtered: boolean;
  line:
    typeof EMPTY_REASON.NOTHING_YET | typeof EMPTY_REASON.NO_MATCH | typeof EMPTY_REASON.ALL_DONE;
  title: string;
  text?: string;
}

/** Why the list is empty. To have no refused refund is good news, and to find nothing is not. */
export const nothingFound = ({ q, eventId, status, days }: Filters): Nothing => {
  const other = days ? 'Try other dates, another event or status.' : 'Try another event or status.';
  if (q) {
    return {
      filtered: true,
      line: EMPTY_REASON.NO_MATCH,
      title: `Nothing for '${q}'`,
      text: 'An order number works here too.',
    };
  }
  switch (status) {
    case ORDER_FILTER.REFUND_REFUSED:
      return {
        filtered: true,
        line: EMPTY_REASON.ALL_DONE,
        title: 'No refused refunds',
        text: 'Nothing here needs you.',
      };
    case ORDER_FILTER.REFUNDING:
      return { filtered: true, line: EMPTY_REASON.ALL_DONE, title: 'No refunds on their way' };
    case ORDER_FILTER.SOLD:
    case ORDER_FILTER.REFUNDED:
    case ORDER_FILTER.CANCELLED:
      return {
        filtered: true,
        line: EMPTY_REASON.NO_MATCH,
        title: 'No orders like that',
        text: other,
      };
    case null:
      return eventId || days
        ? { filtered: true, line: EMPTY_REASON.NO_MATCH, title: 'No orders like that', text: other }
        : {
            filtered: false,
            line: EMPTY_REASON.NOTHING_YET,
            title: 'No orders yet',
            text: 'The first one shows up here when a ticket is sold.',
          };
  }
};
