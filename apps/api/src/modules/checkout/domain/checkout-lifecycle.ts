import {
  CHECKOUT_STATUS,
  type CheckoutStatus,
  REFUND_REASON,
  VISIBLE_CHECKOUT_STATUS,
  type VisibleCheckoutStatus,
} from '@kataar/shared';
import { PAYMENT_EVENT_KIND } from '@/common/constants/payments.js';
import { PAYMENT_EVENT_ACTION } from '@/modules/checkout/constants/checkout.js';

export type PaymentEventAction =
  | { action: typeof PAYMENT_EVENT_ACTION.SETTLE }
  | { action: typeof PAYMENT_EVENT_ACTION.RECORD_FAILURE }
  | {
      action: typeof PAYMENT_EVENT_ACTION.REFUND;
      reason: typeof REFUND_REASON.LATE_PAYMENT | typeof REFUND_REASON.DUPLICATE_PAYMENT;
    }
  | { action: typeof PAYMENT_EVENT_ACTION.IGNORE };

interface CheckoutState {
  status: CheckoutStatus;
  /** The payment this checkout settled or is refunding, if any. */
  providerPaymentId: string | null;
}

interface PaymentEventFacts {
  kind: typeof PAYMENT_EVENT_KIND.PAYMENT_CAPTURED | typeof PAYMENT_EVENT_KIND.PAYMENT_FAILED;
  providerPaymentId: string;
}

/**
 * What to do with a payment webhook, given its checkout. Money that cannot become a booking always goes back; a
 * delivery of a payment the checkout already settled changes nothing.
 */
export const actionForPaymentEvent = (
  checkout: CheckoutState,
  event: PaymentEventFacts,
): PaymentEventAction => {
  const open =
    checkout.status === CHECKOUT_STATUS.OPENING ||
    checkout.status === CHECKOUT_STATUS.AWAITING_PAYMENT;
  switch (event.kind) {
    case PAYMENT_EVENT_KIND.PAYMENT_FAILED:
      return open
        ? { action: PAYMENT_EVENT_ACTION.RECORD_FAILURE }
        : { action: PAYMENT_EVENT_ACTION.IGNORE };
    case PAYMENT_EVENT_KIND.PAYMENT_CAPTURED: {
      if (open) {
        return { action: PAYMENT_EVENT_ACTION.SETTLE };
      }
      const samePayment = checkout.providerPaymentId === event.providerPaymentId;
      if (checkout.status === CHECKOUT_STATUS.COMPLETED && samePayment) {
        return { action: PAYMENT_EVENT_ACTION.IGNORE };
      }
      // Refunding the same payment again is safe: a refund is keyed by its payment, so it starts once.
      return {
        action: PAYMENT_EVENT_ACTION.REFUND,
        reason:
          checkout.providerPaymentId === null || samePayment
            ? REFUND_REASON.LATE_PAYMENT
            : REFUND_REASON.DUPLICATE_PAYMENT,
      };
    }
  }
};

export const visibleStatus = (
  status: CheckoutStatus,
  holdExpiresAt: Date,
  now: Date,
): VisibleCheckoutStatus => {
  return status === CHECKOUT_STATUS.AWAITING_PAYMENT && now.getTime() >= holdExpiresAt.getTime()
    ? VISIBLE_CHECKOUT_STATUS.EXPIRED
    : status;
};
