import type { RefundStatus } from '@kataar/shared';

/** One time a refund was sent to the provider. Asking again after a refusal is the next attempt at the same refund. */
export interface RefundAttempt {
  refundId: string;
  attempt: number;
}

/**
 * What the provider knows an attempt by. Each needs its own: under an old name the provider would only repeat its old
 * refusal. The first is the refund's id alone.
 */
export const refundRef = (refundId: string, attempt: number): string => (attempt === 1 ? refundId : `${refundId}:${attempt}`);

const REF = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?::([1-9]\d*))?$/i;

/** Null for a refund that was made outside Kataar. */
export function readRefundRef(ref: string | null): RefundAttempt | null {
  const [, refundId, attempt = 1] = REF.exec(ref ?? '') ?? [];
  return refundId === undefined ? null : { refundId, attempt: Number(attempt) };
}

/**
 * Whether a provider's report changes the refund. A refusal counts only for the attempt under way: webhooks arrive late
 * and more than once. Money that did arrive counts from any attempt.
 */
export function settles(refund: { status: RefundStatus; attempt: number }, report: { outcome: 'succeeded' | 'failed'; attempt: number }): boolean {
  switch (report.outcome) {
    case 'succeeded':
      return refund.status !== 'succeeded';
    case 'failed':
      return refund.status === 'pending' && refund.attempt === report.attempt;
  }
}
