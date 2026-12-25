export const CHECKOUT_STATUSES = [
  // The checkout exists; its payment is being opened at the provider.
  'opening',
  // The buyer can pay, until the hold expires.
  'awaiting_payment',
  // Paid, and the hold became a booking.
  'completed',
  // The payment that closed this checkout is being returned to the buyer.
  'refunding',
  'refunded',
  // The provider refused to open a payment.
  'failed',
] as const;
export type CheckoutStatus = (typeof CHECKOUT_STATUSES)[number];

export const REFUND_REASONS = [
  // Paid after the hold expired or its seats were lost: money with no booking to give.
  'late_payment',
  // A second payment for a checkout that already has one.
  'duplicate_payment',
  // The organizer refunded a sold booking.
  'organizer_request',
  // The buyer gave a sold booking back, because its event was given another date.
  'buyer_request',
] as const;
export type RefundReason = (typeof REFUND_REASONS)[number];

export const REFUND_STATUSES = ['pending', 'succeeded', 'failed'] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

/** What the API shows: a checkout still waiting when its hold ran out can no longer be paid for. */
export type VisibleCheckoutStatus = CheckoutStatus | 'expired';
