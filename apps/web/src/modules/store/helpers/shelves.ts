import { formatDateTime, formatPrice } from '@/common/helpers/format';
import type { ListedEvent } from '@/common/types/event';

interface Shelves {
  /** The one event the page is about: the first that still has tickets, or else the first on sale. */
  lead: ListedEvent | undefined;
  more: ListedEvent[];
  closed: ListedEvent[];
}

export function shelvesOf(events: ListedEvent[]): Shelves {
  const onSale = events.filter(({ status }) => status === 'on_sale');
  const lead = onSale.find(({ left }) => left !== 'none') ?? onSale[0];
  return { lead, more: onSale.filter((event) => event !== lead), closed: events.filter(({ status }) => status === 'closed') };
}

/** The words on the lead event's button. */
export function invitation({ cheapest, left, salesOpenAt, venue }: ListedEvent): string {
  if (left === 'none') return 'Sold out, see the event';
  if (salesOpenAt) return `Sales open ${formatDateTime(salesOpenAt, venue.timezone)}`;
  return cheapest.priceMinor === 0 ? 'Get free tickets' : `Tickets from ${formatPrice(cheapest.priceMinor, cheapest.currency)}`;
}
