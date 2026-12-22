import type { CheckoutScreenProps } from '@/modules/checkout/types';
import type { Checkout, Hold } from '@/modules/checkout/types';

type CheckoutState = CheckoutScreenProps['state'];

/** `windowOpen`: Razorpay's window is open, or said it took the payment and the webhook has not arrived yet. */
export function checkoutState(hold: Hold, checkout: Checkout | null, windowOpen: boolean): CheckoutState {
  if (hold.status === 'confirmed') return 'confirmed';
  switch (checkout?.status) {
    case 'completed':
      return 'confirmed';
    case 'refunding':
    case 'refunded':
      return 'refunding';
    case 'expired':
    case 'opening':
    case 'awaiting_payment':
    case 'failed':
    case undefined:
      if (hold.status !== 'active') return 'expired';
      return windowOpen ? 'paying' : 'ready';
  }
}

/** Whether the server can still change what the page shows. A payment made just in time may arrive after expiry. */
export function mayStillChange(state: CheckoutState): boolean {
  switch (state) {
    case 'ready':
    case 'paying':
    case 'expired':
      return true;
    case 'confirmed':
    case 'refunding':
      return false;
  }
}
