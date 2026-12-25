import { valuesOf } from '../helpers/values-of.ts';
import type { ValueOf } from '../types/helpers.ts';

export const CHECKOUT_STATUS = {
  // The checkout exists; its payment is being opened at the provider.
  OPENING: 'opening',
  // The buyer can pay, until the hold expires.
  AWAITING_PAYMENT: 'awaiting_payment',
  // Paid, and the hold became a booking.
  COMPLETED: 'completed',
  // The payment that closed this checkout is being returned to the buyer.
  REFUNDING: 'refunding',
  REFUNDED: 'refunded',
  // The provider refused to open a payment.
  FAILED: 'failed',
} as const;
export type CheckoutStatus = ValueOf<typeof CHECKOUT_STATUS>;
export const CHECKOUT_STATUSES = valuesOf(CHECKOUT_STATUS);

export const REFUND_REASON = {
  // Paid after the hold expired or its seats were lost: money with no booking to give.
  LATE_PAYMENT: 'late_payment',
  // A second payment for a checkout that already has one.
  DUPLICATE_PAYMENT: 'duplicate_payment',
  // The organizer refunded a sold booking.
  ORGANIZER_REQUEST: 'organizer_request',
  // The buyer gave a sold booking back, because its event was given another date.
  BUYER_REQUEST: 'buyer_request',
} as const;
export type RefundReason = ValueOf<typeof REFUND_REASON>;
export const REFUND_REASONS = valuesOf(REFUND_REASON);

export const REFUND_STATUS = {
  PENDING: 'pending',
  SUCCEEDED: 'succeeded',
  FAILED: 'failed',
} as const;
export type RefundStatus = ValueOf<typeof REFUND_STATUS>;
export const REFUND_STATUSES = valuesOf(REFUND_STATUS);

/** What the API shows: a checkout still waiting when its hold ran out can no longer be paid for. */
export const VISIBLE_CHECKOUT_STATUS = { ...CHECKOUT_STATUS, EXPIRED: 'expired' } as const;
export type VisibleCheckoutStatus = ValueOf<typeof VISIBLE_CHECKOUT_STATUS>;
