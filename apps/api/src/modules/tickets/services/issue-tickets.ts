import { and, eq, isNull } from 'drizzle-orm';
import { tickets } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import type { SoldBooking } from '@/modules/tickets/types/services.js';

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
