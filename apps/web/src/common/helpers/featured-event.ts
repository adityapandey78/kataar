import { PLACES_LEFT } from '@kataar/shared';
import { formatDateTime, formatDayTime, formatPrice } from '@/common/helpers/format';
import type { ListedEvent } from '@/common/types/event';

export const featuredEvent = <T extends Pick<ListedEvent, 'left'>>(events: T[]): T | undefined =>
  events.find(({ left }) => left !== PLACES_LEFT.NONE) ?? events[0];

export const eventButtonText = ({
  cheapest,
  left,
  salesOpenAt,
  nextTicketsAt,
  venue,
}: ListedEvent): string => {
  if (left === PLACES_LEFT.NONE) {
    return 'Sold out, see the event';
  }
  if (salesOpenAt) {
    return `Sales open ${formatDateTime(salesOpenAt, venue.timezone)}`;
  }
  if (nextTicketsAt) {
    return `Next tickets ${formatDayTime(nextTicketsAt, venue.timezone)}`;
  }
  return cheapest.priceMinor === 0
    ? 'Get free tickets'
    : `Tickets from ${formatPrice(cheapest.priceMinor, cheapest.currency)}`;
};
