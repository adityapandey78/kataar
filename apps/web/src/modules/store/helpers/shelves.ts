import { EVENT_STATUS } from '@kataar/shared';
import { leadOf } from '@/common/helpers/invitation';
import type { ListedEvent } from '@/common/types/event';
import type { Shelves } from '@/modules/store/types/helpers';

export const shelvesOf = (events: ListedEvent[]): Shelves => {
  const onSale = events.filter(({ status }) => status === EVENT_STATUS.ON_SALE);
  const lead = leadOf(onSale);
  return {
    lead,
    more: onSale.filter((event) => event !== lead),
    closed: events.filter(({ status }) => status === EVENT_STATUS.CLOSED),
  };
};
