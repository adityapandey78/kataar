import { loadScript } from '@/common/helpers/load-script';
import { logFailure } from '@/common/helpers/log-failure';
import { NetworkError } from '@/common/services/api';
import type { RazorpayOptions } from '@/modules/checkout/types/services';

/** Only `pnpm demo` sets the variable, to open its own test window instead. */
const SCRIPT_URL =
  process.env.NEXT_PUBLIC_RAZORPAY_SCRIPT_URL ?? 'https://checkout.razorpay.com/v1/checkout.js';

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => { open(): void };
  }
}

/**
 * True when Razorpay says that it was paid, false when they closed the window, and an error when it did not open. None is proof: the tickets
 * come from Razorpay's signed webhook to the API, which the checkout page waits for.
 */
export const payWithRazorpay = async (payment: {
  keyId: string;
  orderId: string;
  storeName: string;
  description: string;
  email: string;
}): Promise<boolean> => {
  try {
    if (!window.Razorpay) {
      await loadScript(SCRIPT_URL);
    }
    return await new Promise((resolve) => {
      new window.Razorpay!({
        key: payment.keyId,
        order_id: payment.orderId,
        name: payment.storeName,
        description: payment.description,
        prefill: { email: payment.email },
        handler: () => resolve(true),
        modal: { ondismiss: () => resolve(false) },
      }).open();
    });
  } catch (failure) {
    logFailure(failure);
    // A blocked or broken script, most likely. Kataar itself has answered, so it is not to blame
    throw new NetworkError(true);
  }
};
