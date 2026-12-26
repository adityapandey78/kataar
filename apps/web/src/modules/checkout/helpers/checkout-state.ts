import { HOLD_STATUS, REFUND_REASON, VISIBLE_CHECKOUT_STATUS } from '@kataar/shared';
import {
  CHECKOUT_STATE,
  type CheckoutState,
  PAYMENT_WINDOW,
  type PaymentWindow,
} from '@/modules/checkout/constants/checkout';
import type { Checkout, Hold } from '@/modules/checkout/types/checkout';

export const getCheckoutState = (
  hold: Hold,
  checkout: Checkout | null,
  paymentWindow: PaymentWindow,
  isEventCancelled: boolean,
): CheckoutState => {
  const state = getStateOfOrder(hold, checkout, paymentWindow);
  const endsWithEvent = state === CHECKOUT_STATE.CONFIRMED || state === CHECKOUT_STATE.READY;
  // With free tickets nothing but the event itself says that they are taken back
  return isEventCancelled && endsWithEvent ? CHECKOUT_STATE.CANCELLED : state;
};

const getStateOfOrder = (
  hold: Hold,
  checkout: Checkout | null,
  paymentWindow: PaymentWindow,
): CheckoutState => {
  switch (checkout?.status) {
    case VISIBLE_CHECKOUT_STATUS.COMPLETED:
      return CHECKOUT_STATE.CONFIRMED;
    case VISIBLE_CHECKOUT_STATUS.REFUNDING:
    case VISIBLE_CHECKOUT_STATUS.REFUNDED:
      // A hold that was sold stays confirmed after a refund, so it cannot tell
      return wasRefundRequested(checkout) ? CHECKOUT_STATE.CANCELLED : CHECKOUT_STATE.REFUNDING;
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
      return STATE_BY_PAYMENT_WINDOW[paymentWindow];
  }
};

const wasRefundRequested = ({ refunds }: Checkout): boolean =>
  refunds.some(
    ({ reason }) =>
      reason === REFUND_REASON.ORGANIZER_REQUEST || reason === REFUND_REASON.BUYER_REQUEST,
  );

const STATE_BY_PAYMENT_WINDOW = {
  [PAYMENT_WINDOW.CLOSED]: CHECKOUT_STATE.READY,
  [PAYMENT_WINDOW.OPEN]: CHECKOUT_STATE.PAYING,
  [PAYMENT_WINDOW.PAID]: CHECKOUT_STATE.CONFIRMING,
} as const satisfies Record<PaymentWindow, CheckoutState>;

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

/** A payment made just in time may arrive after expiry. */
export const canStillChange = (state: CheckoutState): boolean => {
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

export const isPayable = (state: CheckoutState): boolean =>
  state === CHECKOUT_STATE.READY || state === CHECKOUT_STATE.PAYING;

export const hasNoTickets = (state: CheckoutState): boolean =>
  state === CHECKOUT_STATE.EXPIRED ||
  state === CHECKOUT_STATE.REFUNDING ||
  state === CHECKOUT_STATE.CANCELLED;
