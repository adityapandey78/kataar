import { EVENT_STATUS, HTTP_METHOD, type Json, type PaidBy, type TillView } from '@kataar/shared';
import { api, orNull } from '@/common/services/api';
import { query, salesQuestion } from '@/common/services/sales';
import { atTheDoor } from '@/modules/event/helpers/box-office';
import { getEvent } from '@/modules/event/services/event-api';

export interface DoorHold {
  id: string;
  expiresAt: string;
  totalMinor: number;
  currency: string;
}
export interface Sale {
  paidBy: PaidBy;
  buyerName: string;
  buyerEmail: string | null;
}
export type Till = Json<TillView>;

interface DoorRequest {
  seatIds: string[];
  generalAdmission: { sectionId: string; quantity: number }[];
  /** What the seller has read, and said to whoever stands there. Nothing is held when it is more by now. */
  expectedTotalMinor: number;
}

/** For buyers an event reads as closed once it has started. At the door it sells on, so whether it is on sale is the organizer's answer. */
export const doorQuestion = (storeSlug: string, eventId: string) => ({
  key: ['door', storeSlug, eventId],
  ask: async () => {
    const [event, sales] = await Promise.all([
      orNull(getEvent(storeSlug, eventId)),
      salesQuestion(eventId).ask(),
    ]);
    return (
      event &&
      sales && { event: atTheDoor(event), onSale: sales.show.status === EVENT_STATUS.ON_SALE }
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

export const letGoAtDoor = (holdId: string) => api(HTTP_METHOD.DELETE, `/v1/holds/${holdId}`);

/** Null: today. */
export const tillQuestion = (day: string | null) => ({
  key: ['till', day],
  ask: () => api<Till>(HTTP_METHOD.GET, `/v1/reports/till?${query({ day })}`),
});
