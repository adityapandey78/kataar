import type { ValueOf } from '@kataar/shared';

/** What Razorpay's window last said. `paid` is not proof: the tickets come once its signed message has reached the API. */
export const PAYMENT_WINDOW = {
  CLOSED: 'closed',
  OPEN: 'open',
  PAID: 'paid',
} as const;
export type PaymentWindow = ValueOf<typeof PAYMENT_WINDOW>;

/** How a payment window ended. */
export const PAYMENT_WINDOW_RESULT = {
  PAID: 'paid',
  CLOSED: 'closed',
  UNOPENED: 'unopened',
} as const;
export type PaymentWindowResult = ValueOf<typeof PAYMENT_WINDOW_RESULT>;

export const CHECKOUT_STATE = {
  /** Can pay, or claim when the total is 0. */
  READY: 'ready',
  /** The provider's window is open. */
  PAYING: 'paying',
  /** It says that it was paid, and the API has not heard yet. */
  CONFIRMING: 'confirming',
  /** Tickets issued. */
  CONFIRMED: 'confirmed',
  /** Time ran out. */
  EXPIRED: 'expired',
  /** Paid too late: the money is going back, or already has. `refund` says which. */
  REFUNDING: 'refunding',
  /** The organizer refunded the order afterwards, or called off the event. */
  CANCELLED: 'cancelled',
} as const;
export type CheckoutState = ValueOf<typeof CHECKOUT_STATE>;
