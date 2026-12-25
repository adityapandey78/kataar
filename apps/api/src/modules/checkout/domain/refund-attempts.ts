import { REFUND_STATUS } from '@kataar/shared';
import { REFUND_CHANGE, type RefundChange } from '@/modules/checkout/constants/checkout.js';
import type { RefundAttempt, RefundState } from '@/modules/checkout/types/domain.js';

/**
 * What the provider knows an attempt by. Each needs its own: under an old name the provider would only repeat its old
 * refusal. The first is the refund's id alone.
 */
export const toRefundRef = (refundId: string, attempt: number): string =>
  attempt === 1 ? refundId : `${refundId}:${attempt}`;

const REFUND_REF = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?::([1-9]\d*))?$/i;

/** Null for a refund that was made outside Kataar. */
export const parseRefundRef = (ref: string | null): RefundAttempt | null => {
  const [, refundId, attempt = 1] = REFUND_REF.exec(ref ?? '') ?? [];
  return refundId === undefined ? null : { refundId, attempt: Number(attempt) };
};

/**
 * What a provider's report does to the refund, or null for old news: webhooks arrive late and more than once.
 * Money that arrived counts from any attempt, once. A refusal counts only for the attempt under way. A failure of the
 * attempt that was paid means the buyer's bank sent the money back.
 */
export const decideRefundChange = (
  refund: RefundState,
  report: {
    outcome: typeof REFUND_STATUS.SUCCEEDED | typeof REFUND_STATUS.FAILED;
    attempt: number;
  },
): RefundChange | null => {
  const isPaidAttempt = report.attempt === refund.paidAttempt;
  const hasArrived = refund.status === REFUND_STATUS.SUCCEEDED;
  switch (report.outcome) {
    case REFUND_STATUS.SUCCEEDED:
      return hasArrived || isPaidAttempt ? null : REFUND_CHANGE.PAID;
    case REFUND_STATUS.FAILED: {
      if (hasArrived) {
        return isPaidAttempt ? REFUND_CHANGE.RETURNED : null;
      }
      const isUnderWay =
        refund.status === REFUND_STATUS.PENDING && refund.attempt === report.attempt;
      return isUnderWay ? REFUND_CHANGE.REFUSED : null;
    }
  }
};
