import { and, eq, isNull } from 'drizzle-orm';
import type { Tx } from '../../../common/db/db.js';
import { tickets } from '../../../common/db/schema/index.js';

export interface SoldBooking {
  orgId: string;
  eventId: string;
  bookingId: string;
  ownerId: string | null;
  soldAt: Date;
  seats: { seatId: string; sectionId: string; ticketTypeId: string }[];
  generalAdmission: { sectionId: string; ticketTypeId: string; quantity: number }[];
}

/** Issues a booking's tickets inside the transaction that sells it: nobody can have paid and hold no ticket. */
export async function issueTickets(tx: Tx, booking: SoldBooking): Promise<void> {
  const { orgId, eventId, bookingId, ownerId, soldAt } = booking;
  const places = booking.generalAdmission.flatMap(({ quantity, sectionId, ticketTypeId }) =>
    Array.from({ length: quantity }, () => ({ sectionId, ticketTypeId, seatId: null })),
  );
  await tx.insert(tickets).values([...booking.seats, ...places].map((admission) => ({ orgId, eventId, bookingId, ownerId, issuedAt: soldAt, ...admission })));
}

export async function cancelTickets(tx: Tx, bookingId: string, cancelledAt: Date): Promise<void> {
  await tx.update(tickets).set({ cancelledAt }).where(and(eq(tickets.bookingId, bookingId), isNull(tickets.cancelledAt)));
}
