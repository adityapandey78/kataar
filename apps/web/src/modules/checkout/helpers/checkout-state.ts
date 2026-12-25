import { HOLD_STATUS, REFUND_REASON, VISIBLE_CHECKOUT_STATUS } from '@kataar/shared';
import {
  CHECKOUT_STATE,
  PAYMENT_WINDOW,
  type PaymentWindow,
} from '@/modules/checkout/constants/checkout';
import type { Checkout, Hold } from '@/modules/checkout/types/checkout';
import type { CheckoutState } from '@/modules/checkout/types/helpers';

export const checkoutState = (
  hold: Hold,
  checkout: Checkout | null,
  payment: PaymentWindow,
  isEventOff: boolean,
): CheckoutState => {
  const state = stateOf(hold, checkout, payment);
  // With free tickets nothing but the event itself says that they are taken back
  return isEventOff && (state === CHECKOUT_STATE.CONFIRMED || state === CHECKOUT_STATE.READY)
    ? CHECKOUT_STATE.CANCELLED
    : state;
};

const stateOf = (hold: Hold, checkout: Checkout | null, payment: PaymentWindow): CheckoutState => {
  switch (checkout?.status) {
    case VISIBLE_CHECKOUT_STATUS.COMPLETED:
      return CHECKOUT_STATE.CONFIRMED;
    case VISIBLE_CHECKOUT_STATUS.REFUNDING:
    case VISIBLE_CHECKOUT_STATUS.REFUNDED:
      // A hold that was sold stays confirmed after a refund, so it cannot tell
      return checkout.refunds.some(
        ({ reason }) =>
          reason === REFUND_REASON.ORGANIZER_REQUEST || reason === REFUND_REASON.BUYER_REQUEST,
      )
        ? CHECKOUT_STATE.CANCELLED
        : CHECKOUT_STATE.REFUNDING;
    case VISIBLE_CHECKOUT_STATUS.EXPIRED:
    case VISIBLE_CHECKOUT_STATUS.OPENING:
    case VISIBLE_CHECKOUT_STATUS.AWAITING_PAYMENT:
    case VISIBLE_CHECKOUT_STATUS.FAILED:
    case undefined:
      if (hold.status === HOLD_STATUS.CONFIRMED) {
        return CHECKOUT_STATE.CONFIRMED;
      }
      if (hold.status !== HOLD_STATUS.ACTIVE) {
        return CHECKOUT_STATE.EXPIRED;
      }
      return WITH_WINDOW[payment];
  }
};

const WITH_WINDOW = {
  [PAYMENT_WINDOW.CLOSED]: CHECKOUT_STATE.READY,
  [PAYMENT_WINDOW.OPEN]: CHECKOUT_STATE.PAYING,
  [PAYMENT_WINDOW.PAID]: CHECKOUT_STATE.CONFIRMING,
} as const satisfies Record<PaymentWindow, CheckoutState>;

/** Whether the next answer is about to matter, so that it is asked for every two seconds. */
export const isSettling = (state: CheckoutState | null, secondsLeft: number): boolean => {
  switch (state) {
    case CHECKOUT_STATE.PAYING:
    case CHECKOUT_STATE.CONFIRMING:
      return true;
    case CHECKOUT_STATE.READY:
      return secondsLeft === 0;
    case CHECKOUT_STATE.CONFIRMED:
    case CHECKOUT_STATE.EXPIRED:
    case CHECKOUT_STATE.REFUNDING:
    case CHECKOUT_STATE.CANCELLED:
    case null:
      return false;
  }
};

/** Whether the server can still change what the page shows. A payment made just in time may arrive after expiry. */
export const mayStillChange = (state: CheckoutState): boolean => {
  switch (state) {
    case CHECKOUT_STATE.READY:
    case CHECKOUT_STATE.PAYING:
    case CHECKOUT_STATE.CONFIRMING:
    case CHECKOUT_STATE.EXPIRED:
      return true;
    case CHECKOUT_STATE.CONFIRMED:
    case CHECKOUT_STATE.REFUNDING:
    case CHECKOUT_STATE.CANCELLED:
      return false;
  }
};
