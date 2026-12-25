import type { ValueOf } from '@kataar/shared';

/** What a payment provider tells us. */
export const PAYMENT_EVENT_KIND = {
  PAYMENT_CAPTURED: 'payment_captured',
  PAYMENT_FAILED: 'payment_failed',
  REFUND_SUCCEEDED: 'refund_succeeded',
  REFUND_FAILED: 'refund_failed',
} as const;
export type PaymentEventKind = ValueOf<typeof PAYMENT_EVENT_KIND>;
