import type { Json, PaidBy, TillView } from '@kataar/shared';
import { api } from '@/common/services/api';
import { query } from '@/common/services/sales';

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

/** `key` names this one try, so that pressing again after an answer got lost gives the same places and not more of them. */
export const holdAtDoor = (eventId: string, places: { seatIds: string[]; generalAdmission: { sectionId: string; quantity: number }[] }, key: string) =>
  api<DoorHold>('POST', `/v1/events/${eventId}/holds`, places, { 'idempotency-key': key });

/**
 * Sells what is held, and answers how it was paid. After an answer that got lost it asks again: the API then sells nothing, and answers the
 * order as it was made the first time.
 */
export async function sellAtDoor(holdId: string, sale: Sale): Promise<PaidBy> {
  const { paidBy } = await api<{ paidBy: PaidBy | null }>('POST', `/v1/holds/${holdId}/confirm`, sale);
  return paidBy ?? sale.paidBy;
}

export const letGoAtDoor = (holdId: string) => api('DELETE', `/v1/holds/${holdId}`);

export const fetchTill = (day: string | null) => api<Till>('GET', `/v1/reports/till?${query({ day })}`);
