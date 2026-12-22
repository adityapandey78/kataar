/** What the API shows: a checkout still waiting when its hold ran out can no longer be paid for. */
import type { CheckoutStatus } from '../../../common/constants/checkout.js';

export type VisibleCheckoutStatus = CheckoutStatus | 'expired';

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
