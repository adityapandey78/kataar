import type { ValueOf } from '@kataar/shared';

/** What Razorpay's window last said. `paid` is not proof: the tickets come once its signed message has reached the API. */
export const PAYMENT_WINDOW = {
  CLOSED: 'closed',
  OPEN: 'open',
  PAID: 'paid',
} as const;
export type PaymentWindow = ValueOf<typeof PAYMENT_WINDOW>;

export const CHECKOUT_STATE = {
  /** Can pay, or claim when the total is 0. */
  READY: 'ready',
  PAYING: 'paying',
  /** It says that it was paid, and the API has not heard yet. */
  CONFIRMING: 'confirming',
  CONFIRMED: 'confirmed',
  EXPIRED: 'expired',
  /** Paid too late: the money is going back, or already has. `refund` says which. */
  REFUNDING: 'refunding',
  /** The organizer refunded the order afterwards, or called off the event. */
  CANCELLED: 'cancelled',
} as const;
export type CheckoutState = ValueOf<typeof CHECKOUT_STATE>;
