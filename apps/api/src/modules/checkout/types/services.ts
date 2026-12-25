import type { PaymentProviderName, REFUND_STATUS, RefundReason } from '@kataar/shared';
import type { PAYMENT_EVENT_KIND } from '@/common/constants/payments.js';
import type { AuditActor, AuditEventInput } from '@/common/types/audit.js';
import type { PaymentEvent } from '@/modules/payments/types/providers.js';

export interface RefundOrder {
  orgId: string;
  checkoutId: string;
  provider: PaymentProviderName;
  providerPaymentId: string;
  amountMinor: number;
  currency: string;
  reason: RefundReason;
  /** Which time it is sent to the provider. Optional, because workflows saved before retries existed do not have it. */
  attempt?: number;
}

export interface PaidOrder {
  bookingId: string;
  /** Null: free, or paid to the organizer. */
  checkoutId: string | null;
}

/** Who takes an order back, and what that is called in the activity. */
export type RefundRequestedBy = Pick<AuditEventInput, 'actor' | 'action'> & {
  reason?: RefundReason;
};

/** What the provider said to a refund request. A refusal is an answer, not an error: only a person tries again. */
export type ProviderAnswer =
  | {
      outcome: typeof REFUND_STATUS.SUCCEEDED | typeof REFUND_STATUS.PENDING;
      providerRefundId: string;
    }
  | { outcome: typeof REFUND_STATUS.FAILED; providerRefundId: null };

export interface CancelledEvent {
  orgId: string;
  eventId: string;
  /** Who cancelled it, or tries its refunds again. */
  actor: AuditActor;
}

export type PaymentAttemptEvent = Extract<
  PaymentEvent,
  { kind: typeof PAYMENT_EVENT_KIND.PAYMENT_CAPTURED | typeof PAYMENT_EVENT_KIND.PAYMENT_FAILED }
>;

export interface ReconciliationReport {
  paymentsChecked: number;
  /** Payments that could not be applied (logged); the next run tries them again. */
  failures: number;
  /** Refunds started or confirmed running: late or duplicate payments found, and refunds a crash left unstarted. */
  refunds: number;
}
