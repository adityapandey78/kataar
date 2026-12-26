import type { PaymentProviderName, REFUND_STATUS, RefundReason } from '@kataar/shared';
import type { AuditActor, AuditEventInput } from '@/common/types/audit.js';
import type {
  PaymentCapturedEvent,
  PaymentFailedEvent,
} from '@/modules/payments/types/providers.js';

// RefundOrder, OrderToCancel, ProviderAnswer and CancelledEvent are saved with running workflows: add fields to them only
// as optional ones, and never rename one.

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

export interface OrderToCancel {
  bookingId: string;
  /** Null: free, or paid to the organizer. */
  checkoutId: string | null;
}

export type RefundRequestedBy = Pick<AuditEventInput, 'actor' | 'action'> & {
  reason?: RefundReason;
};

/** A refusal is an answer, not an error: only a person tries again. */
export type ProviderAnswer =
  | {
      outcome: typeof REFUND_STATUS.SUCCEEDED | typeof REFUND_STATUS.PENDING;
      providerRefundId: string;
    }
  | { outcome: typeof REFUND_STATUS.FAILED; providerRefundId: null };

export interface CancelledEvent {
  orgId: string;
  eventId: string;
  actor: AuditActor;
}

export type PaymentAttemptEvent = PaymentCapturedEvent | PaymentFailedEvent;

export interface PaymentRoute {
  orgId: string;
  checkoutId: string;
}

export interface ReconciliationReport {
  paymentsChecked: number;
  /** Payments that could not be applied (logged); the next run tries them again. */
  failures: number;
  refunds: number;
}
