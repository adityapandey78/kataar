/** The words above the list. A refused refund is a kind of `refunding`, but the one that needs a person. */
export const STATUS_FILTERS = [
  { value: null, name: 'All' },
  { value: 'sold', name: 'Sold' },
  { value: 'refunding', name: 'Going back' },
  { value: 'refunded', name: 'Refunded' },
  { value: 'refused', name: 'Refund refused' },
] as const;

/** The API searches from this many letters. */
const SHORTEST_SEARCH = 2;

/** What is searched for, or null while it is too short to be a search. */
export function searchOf(typed: string | null): string | null {
  const q = typed?.trim() ?? '';
  return q.length >= SHORTEST_SEARCH ? q : null;
}

export interface Filters {
  eventId: string | null;
  status: (typeof STATUS_FILTERS)[number]['value'];
  q: string | null;
}

/** What the address asks for. Anything it may not ask for is left out, so a mistyped one shows every order. */
export function readFilters(address: URLSearchParams): Filters {
  return {
    eventId: address.get('eventId') || null,
    status: STATUS_FILTERS.find(({ value }) => value !== null && value === address.get('status'))?.value ?? null,
    q: searchOf(address.get('q')),
  };
}

export function ordersPath(filters: Filters): string {
  const query = new URLSearchParams(Object.entries(filters).filter((entry): entry is [string, string] => Boolean(entry[1]))).toString();
  return `/dashboard/orders${query && `?${query}`}`;
}

export const toQuery = ({ eventId, status, q }: Filters) => ({
  eventId,
  q,
  status: status === 'refused' ? null : status,
  refundRefused: status === 'refused' ? ('true' as const) : null,
});

/** How many of the newest orders someone has not been shown. */
export function countNew(newest: { id: string }[], shown: { id: string }[]): number {
  const known = new Set(shown.map(({ id }) => id));
  return newest.filter(({ id }) => !known.has(id)).length;
}
