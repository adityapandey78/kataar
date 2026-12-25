import type { Checkout, CheckoutScreenProps, Hold, PaymentWindow } from '@/modules/checkout/types';

type CheckoutState = CheckoutScreenProps['state'];

export const checkoutState = (
  hold: Hold,
  checkout: Checkout | null,
  payment: PaymentWindow,
  isEventOff: boolean,
): CheckoutState => {
  const state = stateOf(hold, checkout, payment);
  // With free tickets nothing but the event itself says that they are taken back
  return isEventOff && (state === 'confirmed' || state === 'ready') ? 'cancelled' : state;
};

const stateOf = (hold: Hold, checkout: Checkout | null, payment: PaymentWindow): CheckoutState => {
  switch (checkout?.status) {
    case 'completed':
      return 'confirmed';
    case 'refunding':
    case 'refunded':
      // A hold that was sold stays confirmed after a refund, so it cannot tell
      return checkout.refunds.some(
        ({ reason }) => reason === 'organizer_request' || reason === 'buyer_request',
      )
        ? 'cancelled'
        : 'refunding';
    case 'expired':
    case 'opening':
    case 'awaiting_payment':
    case 'failed':
    case undefined:
      if (hold.status === 'confirmed') {
        return 'confirmed';
      }
      if (hold.status !== 'active') {
        return 'expired';
      }
      return WITH_WINDOW[payment];
  }
};

const WITH_WINDOW = {
  closed: 'ready',
  open: 'paying',
  paid: 'confirming',
} as const satisfies Record<PaymentWindow, CheckoutState>;

/** Whether the next answer is about to matter, so that it is asked for every two seconds. */
export const isSettling = (state: CheckoutState | null, secondsLeft: number): boolean => {
  switch (state) {
    case 'paying':
    case 'confirming':
      return true;
    case 'ready':
      return secondsLeft === 0;
    case 'confirmed':
    case 'expired':
    case 'refunding':
    case 'cancelled':
    case null:
      return false;
  }
};

/** Whether the server can still change what the page shows. A payment made just in time may arrive after expiry. */
export const mayStillChange = (state: CheckoutState): boolean => {
  switch (state) {
    case 'ready':
    case 'paying':
    case 'confirming':
    case 'expired':
      return true;
    case 'confirmed':
    case 'refunding':
    case 'cancelled':
      return false;
  }
};
