import { formatDateTime, formatDayTime, formatPrice } from '@/common/helpers/format';
import type { ListedEvent } from '@/common/types/event';

/** The event that a page is about: the first that somebody can still go to. */
export const leadOf = <T extends Pick<ListedEvent, 'left'>>(events: T[]): T | undefined =>
  events.find(({ left }) => left !== 'none') ?? events[0];

/** The words on the button of the event that a page is about. */
export const invitation = ({
  cheapest,
  left,
  salesOpenAt,
  nextTicketsAt,
  venue,
}: ListedEvent): string => {
  if (left === 'none') {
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
