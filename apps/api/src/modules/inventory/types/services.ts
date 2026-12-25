import type { bookings } from '@/common/db/schema/index.js';

export interface TypeOfEvent {
  orgId: string;
  eventId: string;
  ticketTypeId: string;
}

export interface Moment {
  salesOpenAt: Date | null;
  now: Date;
}

/** What somebody at the box office said about the buyer. */
export type BoxOfficeSale = Required<
  Pick<typeof bookings.$inferSelect, 'paidBy' | 'buyerName' | 'buyerEmail'>
>;
