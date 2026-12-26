import {
  CHECKOUT_STATUS,
  type CheckoutStatus,
  REFUND_REASON,
  VISIBLE_CHECKOUT_STATUS,
  type VisibleCheckoutStatus,
} from '@kataar/shared';
import { PAYMENT_EVENT_KIND } from '@/common/constants/payments.js';
import { PAYMENT_EVENT_ACTION } from '@/modules/checkout/constants/checkout.js';
import type {
  CheckoutState,
  PaymentEventAction,
  PaymentEventFacts,
} from '@/modules/checkout/types/domain.js';

/**
 * What to do with a payment webhook, given its checkout. Money that cannot become a booking always goes back; a
 * delivery of a payment the checkout already settled changes nothing.
 */
export const decidePaymentAction = (
  checkout: CheckoutState,
  event: PaymentEventFacts,
): PaymentEventAction => {
  const canStillBePaid =
    checkout.status === CHECKOUT_STATUS.OPENING ||
    checkout.status === CHECKOUT_STATUS.AWAITING_PAYMENT;
  switch (event.kind) {
    case PAYMENT_EVENT_KIND.PAYMENT_FAILED:
      return {
        action: canStillBePaid ? PAYMENT_EVENT_ACTION.RECORD_FAILURE : PAYMENT_EVENT_ACTION.IGNORE,
      };
    case PAYMENT_EVENT_KIND.PAYMENT_CAPTURED:
      return canStillBePaid
        ? { action: PAYMENT_EVENT_ACTION.SETTLE }
        : decideUnexpectedPayment(checkout, event.providerPaymentId);
  }
};

/** Money that came for a checkout that is over: paid, refunded or failed. */
const decideUnexpectedPayment = (
  checkout: CheckoutState,
  providerPaymentId: string,
): PaymentEventAction => {
  const isSamePayment = checkout.providerPaymentId === providerPaymentId;
  if (isSamePayment && checkout.status === CHECKOUT_STATUS.COMPLETED) {
    return { action: PAYMENT_EVENT_ACTION.IGNORE };
  }
  const isSecondPayment = checkout.providerPaymentId !== null && !isSamePayment;
  // Refunding the same payment again is safe: a refund is keyed by its payment, so it starts once.
  return {
    action: PAYMENT_EVENT_ACTION.REFUND,
    reason: isSecondPayment ? REFUND_REASON.DUPLICATE_PAYMENT : REFUND_REASON.LATE_PAYMENT,
  };
};

export const toVisibleStatus = (
  status: CheckoutStatus,
  holdExpiresAt: Date,
  now: Date,
): VisibleCheckoutStatus => {
  const hasExpired = status === CHECKOUT_STATUS.AWAITING_PAYMENT && now >= holdExpiresAt;
  return hasExpired ? VISIBLE_CHECKOUT_STATUS.EXPIRED : status;
};
