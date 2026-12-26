import { EVENT_STATUS, HTTP_METHOD, type PaidBy } from '@kataar/shared';
import { toQueryString } from '@/common/helpers/query-string';
import { api, nullIfNotFound } from '@/common/services/api';
import { salesQuery } from '@/common/services/sales';
import { toBoxOfficePrices } from '@/modules/event/helpers/box-office';
import { getEvent } from '@/modules/event/services/event-api';
import type { DoorHold, DoorRequest, Sale, Till } from '@/modules/event/types/services';

/** For buyers an event reads as closed once it has started. At the door it sells on, so whether it is on sale is the organizer's answer. */
export const doorSaleQuery = (storeSlug: string, eventId: string) => ({
  key: ['door', storeSlug, eventId],
  fetch: async () => {
    const [event, sales] = await Promise.all([
      nullIfNotFound(getEvent(storeSlug, eventId)),
      salesQuery(eventId).fetch(),
    ]);
    return (
      event &&
      sales && {
        event: toBoxOfficePrices(event),
        onSale: sales.show.status === EVENT_STATUS.ON_SALE,
      }
    );
  },
});

/** `key` names this one try, so that pressing again after an answer got lost gives the same places and not more of them. */
export const holdAtDoor = (eventId: string, places: DoorRequest, key: string) =>
  api<DoorHold>(HTTP_METHOD.POST, `/v1/events/${eventId}/holds`, places, {
    'idempotency-key': key,
  });

/**
 * Sells what is held, and answers how it was paid. After an answer that got lost it asks again: the API then sells nothing, and answers the
 * order as it was made the first time.
 */
export const sellAtDoor = async (holdId: string, sale: Sale): Promise<PaidBy> => {
  const { paidBy } = await api<{ paidBy: PaidBy | null }>(
    HTTP_METHOD.POST,
    `/v1/holds/${holdId}/confirm`,
    sale,
  );
  return paidBy ?? sale.paidBy;
};

export const releaseDoorHold = (holdId: string) => api(HTTP_METHOD.DELETE, `/v1/holds/${holdId}`);

/** Null: today. */
export const tillQuery = (day: string | null) => ({
  key: ['till', day],
  fetch: () => api<Till>(HTTP_METHOD.GET, `/v1/reports/till?${toQueryString({ day })}`),
});
