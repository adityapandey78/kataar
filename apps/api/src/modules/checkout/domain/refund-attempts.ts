import { REFUND_STATUS, type RefundStatus } from '@kataar/shared';
import { REFUND_CHANGE, type RefundChange } from '@/modules/checkout/constants/checkout.js';

/** One time a refund was sent to the provider. Asking again after a refusal is the next attempt at the same refund. */
export interface RefundAttempt {
  refundId: string;
  attempt: number;
}

/**
 * What the provider knows an attempt by. Each needs its own: under an old name the provider would only repeat its old
 * refusal. The first is the refund's id alone.
 */
export const refundRef = (refundId: string, attempt: number): string =>
  attempt === 1 ? refundId : `${refundId}:${attempt}`;

const REF = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?::([1-9]\d*))?$/i;

/** Null for a refund that was made outside Kataar. */
export const readRefundRef = (ref: string | null): RefundAttempt | null => {
  const [, refundId, attempt = 1] = REF.exec(ref ?? '') ?? [];
  return refundId === undefined ? null : { refundId, attempt: Number(attempt) };
};

interface RefundState {
  status: RefundStatus;
  attempt: number;
  /** The attempt last reported as paid, also after that money came back. */
  paidAttempt: number | null;
}

/**
 * What a provider's report does to the refund, or null for old news: webhooks arrive late and more than once.
 * Money that arrived counts from any attempt, once. A refusal counts only for the attempt under way. A failure of the
 * attempt that was paid means the buyer's bank sent the money back.
 */
export const refundChange = (
  refund: RefundState,
  report: {
    outcome: typeof REFUND_STATUS.SUCCEEDED | typeof REFUND_STATUS.FAILED;
    attempt: number;
  },
): RefundChange | null => {
  const ofPaidAttempt = report.attempt === refund.paidAttempt;
  switch (report.outcome) {
    case REFUND_STATUS.SUCCEEDED:
      return refund.status === REFUND_STATUS.SUCCEEDED || ofPaidAttempt ? null : REFUND_CHANGE.PAID;
    case REFUND_STATUS.FAILED:
      if (refund.status === REFUND_STATUS.SUCCEEDED) {
        return ofPaidAttempt ? REFUND_CHANGE.RETURNED : null;
      }
      return refund.status === REFUND_STATUS.PENDING && refund.attempt === report.attempt
        ? REFUND_CHANGE.REFUSED
        : null;
  }
};
