import { and, eq, isNull } from 'drizzle-orm';
import type { Tx } from '@/common/db/db.js';
import { tickets } from '@/common/db/schema/index.js';

export interface SoldBooking {
  orgId: string;
  eventId: string;
  bookingId: string;
  ownerId: string | null;
  soldAt: Date;
  /** What each costs, by ticket type. */
  prices: Map<string, number>;
  seats: { seatId: string; sectionId: string; ticketTypeId: string }[];
  generalAdmission: { sectionId: string; ticketTypeId: string; quantity: number }[];
}

/** Issues a booking's tickets inside the transaction that sells it: nobody can have paid and hold no ticket. */
export const issueTickets = async (tx: Tx, booking: SoldBooking): Promise<void> => {
  const { orgId, eventId, bookingId, ownerId, soldAt, prices } = booking;
  const places = booking.generalAdmission.flatMap(({ quantity, sectionId, ticketTypeId }) =>
    Array.from({ length: quantity }, () => ({ sectionId, ticketTypeId, seatId: null })),
  );
  const admissions = [...booking.seats, ...places].map((admission) => {
    const priceMinor = prices.get(admission.ticketTypeId);
    if (priceMinor === undefined) {
      throw new Error(`No price for ticket type ${admission.ticketTypeId}`);
    }
    return { orgId, eventId, bookingId, ownerId, issuedAt: soldAt, priceMinor, ...admission };
  });
  await tx.insert(tickets).values(admissions);
};

export const cancelTickets = async (
  tx: Tx,
  bookingId: string,
  cancelledAt: Date,
): Promise<void> => {
  await tx
    .update(tickets)
    .set({ cancelledAt })
    .where(and(eq(tickets.bookingId, bookingId), isNull(tickets.cancelledAt)));
};
