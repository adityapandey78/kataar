import { leadOf } from '@/common/helpers/invitation';
import type { ListedEvent } from '@/common/types/event';

interface Shelves {
  /** The one event the page is about: the first that still has tickets, or else the first on sale. */
  lead: ListedEvent | undefined;
  more: ListedEvent[];
  closed: ListedEvent[];
}

export const shelvesOf = (events: ListedEvent[]): Shelves => {
  const onSale = events.filter(({ status }) => status === 'on_sale');
  const lead = leadOf(onSale);
  return {
    lead,
    more: onSale.filter((event) => event !== lead),
    closed: events.filter(({ status }) => status === 'closed'),
  };
};
