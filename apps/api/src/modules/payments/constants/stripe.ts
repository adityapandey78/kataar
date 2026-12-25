/** Stripe's own words, as its documents give them. */
export const STRIPE_EVENT = {
  PAYMENT_SUCCEEDED: 'payment_intent.succeeded',
  PAYMENT_FAILED: 'payment_intent.payment_failed',
  REFUND_CREATED: 'refund.created',
  REFUND_UPDATED: 'refund.updated',
  REFUND_FAILED: 'refund.failed',
} as const;

export const STRIPE_REFUND_STATUS = {
  SUCCEEDED: 'succeeded',
  FAILED: 'failed',
  CANCELED: 'canceled',
} as const;

/** The parts of the `Stripe-Signature` header. */
export const STRIPE_SIGNATURE_PART = { TIME: 't', SIGNATURE: 'v1' } as const;
