import type { CheckoutStatus, REFUND_REASON, RefundStatus } from '@kataar/shared';
import type { PAYMENT_EVENT_KIND } from '@/common/constants/payments.js';
import type { PAYMENT_EVENT_ACTION } from '@/modules/checkout/constants/checkout.js';

/** One time a refund was sent to the provider. Asking again after a refusal is the next attempt at the same refund. */
export interface RefundAttempt {
  refundId: string;
  attempt: number;
}

export interface RefundState {
  status: RefundStatus;
  attempt: number;
  /** The attempt last reported as paid, also after that money came back. */
  paidAttempt: number | null;
}

export type PaymentEventAction =
  | { action: typeof PAYMENT_EVENT_ACTION.SETTLE }
  | { action: typeof PAYMENT_EVENT_ACTION.RECORD_FAILURE }
  | {
      action: typeof PAYMENT_EVENT_ACTION.REFUND;
      reason: typeof REFUND_REASON.LATE_PAYMENT | typeof REFUND_REASON.DUPLICATE_PAYMENT;
    }
  | { action: typeof PAYMENT_EVENT_ACTION.IGNORE };

export interface CheckoutState {
  status: CheckoutStatus;
  /** The payment this checkout settled or is refunding, if any. */
  providerPaymentId: string | null;
}

export interface PaymentEventFacts {
  kind: typeof PAYMENT_EVENT_KIND.PAYMENT_CAPTURED | typeof PAYMENT_EVENT_KIND.PAYMENT_FAILED;
  providerPaymentId: string;
}

export interface ReturnableOrder {
  /** When the event was last moved since these tickets were chosen. */
  movedAt: Date | null;
  startsAt: Date;
  eventCancelledAt: Date | null;
  checkoutId: string | null;
  totalMinor: number;
}
