import type { ValueOf } from '@kataar/shared';

/** What a payment webhook does to its checkout. */
export const PAYMENT_EVENT_ACTION = {
  SETTLE: 'settle',
  RECORD_FAILURE: 'record_failure',
  REFUND: 'refund',
  IGNORE: 'ignore',
} as const;
export type PaymentEventActionName = ValueOf<typeof PAYMENT_EVENT_ACTION>;

/** What a provider's report does to a refund. */
export const REFUND_CHANGE = {
  PAID: 'paid',
  REFUSED: 'refused',
  /** The buyer's bank sent the money back. */
  RETURNED: 'returned',
} as const;
export type RefundChange = ValueOf<typeof REFUND_CHANGE>;
