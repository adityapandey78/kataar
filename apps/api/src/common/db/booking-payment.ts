import { and, eq, ne } from 'drizzle-orm';
import { CHECKOUT_STATUS } from '@kataar/shared';
import { bookings, checkouts } from '@/common/db/schema/index.js';

/**
 * The payment that became this booking. Not any other of the same hold: the organizer may have confirmed for cash what somebody had begun
 * to pay for. Asked by the hold too, which has the index.
 */
export const isCheckoutOfBooking = and(
  eq(checkouts.holdId, bookings.holdId),
  ne(checkouts.status, CHECKOUT_STATUS.FAILED),
  eq(checkouts.bookingId, bookings.id),
)!;
