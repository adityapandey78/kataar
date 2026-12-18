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

/** What the API shows: a checkout still waiting when its hold ran out can no longer be paid for. */
export type VisibleCheckoutStatus = CheckoutStatus | 'expired';

export const REFUND_REASONS = [
  // Paid after the hold expired or its seats were lost: money with no booking to give.
  'late_payment',
  // A second payment for a checkout that already has one.
  'duplicate_payment',
  // The organizer refunded a sold booking.
  'organizer_request',
] as const;
export type RefundReason = (typeof REFUND_REASONS)[number];

export const REFUND_STATUSES = ['pending', 'succeeded', 'failed'] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

export type PaymentEventAction =
  | { action: 'settle' }
  | { action: 'record_failure' }
  | { action: 'refund'; reason: 'late_payment' | 'duplicate_payment' }
  | { action: 'ignore' };

interface CheckoutState {
  status: CheckoutStatus;
  /** The payment this checkout settled or is refunding, if any. */
  providerPaymentId: string | null;
}

interface PaymentEventFacts {
  kind: 'payment_captured' | 'payment_failed';
  providerPaymentId: string;
}

/**
 * What to do with a payment webhook, given its checkout. Money that cannot become a booking always goes back; a
 * delivery of a payment the checkout already settled changes nothing.
 */
export function actionForPaymentEvent(checkout: CheckoutState, event: PaymentEventFacts): PaymentEventAction {
  const open = checkout.status === 'opening' || checkout.status === 'awaiting_payment';
  switch (event.kind) {
    case 'payment_failed':
      return open ? { action: 'record_failure' } : { action: 'ignore' };
    case 'payment_captured': {
      if (open) return { action: 'settle' };
      const samePayment = checkout.providerPaymentId === event.providerPaymentId;
      if (checkout.status === 'completed' && samePayment) return { action: 'ignore' };
      // Refunding the same payment again is safe: a refund is keyed by its payment, so it starts once.
      return { action: 'refund', reason: checkout.providerPaymentId === null || samePayment ? 'late_payment' : 'duplicate_payment' };
    }
  }
}

export function visibleStatus(status: CheckoutStatus, holdExpiresAt: Date, now: Date): VisibleCheckoutStatus {
  return status === 'awaiting_payment' && now.getTime() >= holdExpiresAt.getTime() ? 'expired' : status;
}
