/** Razorpay's own words, as its documents give them. */
export const RAZORPAY_EVENT = {
  PAYMENT_CAPTURED: 'payment.captured',
  PAYMENT_FAILED: 'payment.failed',
  REFUND_PROCESSED: 'refund.processed',
  REFUND_FAILED: 'refund.failed',
} as const;

export const RAZORPAY_STATUS = {
  CAPTURED: 'captured',
  PROCESSED: 'processed',
  FAILED: 'failed',
  SETTLED: 'settled',
} as const;

export const RAZORPAY_ACCOUNT_STATUS = {
  ACTIVATED: 'activated',
  REQUESTED: 'requested',
  UNDER_REVIEW: 'under_review',
} as const;
