import { and, eq, ne } from 'drizzle-orm';
import { bookings, checkouts } from '@/common/db/schema/index.js';

/**
 * The payment that became this booking. Not any other of the same hold: the organizer may have confirmed for cash what somebody had begun
 * to pay for. Asked by the hold too, which has the index.
 */
export const paidFor = and(
  eq(checkouts.holdId, bookings.holdId),
  ne(checkouts.status, 'failed'),
  eq(checkouts.bookingId, bookings.id),
)!;
