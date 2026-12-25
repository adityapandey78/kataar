import { loadScript } from '@/common/helpers/load-script';
import {
  PAYMENT_WINDOW_RESULT,
  type PaymentWindowResult,
} from '@/modules/checkout/constants/checkout';

/** Only `pnpm demo` sets the variable, to open its own test window instead. */
const SCRIPT_URL =
  process.env.NEXT_PUBLIC_RAZORPAY_SCRIPT_URL ?? 'https://checkout.razorpay.com/v1/checkout.js';

interface RazorpayOptions {
  key: string;
  order_id: string;
  name: string;
  description: string;
  prefill: { email: string };
  handler(): void;
  modal: { ondismiss(): void };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => { open(): void };
  }
}

/**
 * Opens Razorpay's payment window. Resolves `paid` when Razorpay says so, `closed`, or `unopened` when there was no window to pay in.
 * None is proof: the tickets come from Razorpay's signed webhook to the API, which the checkout page waits for.
 */
export const payWithRazorpay = async (payment: {
  keyId: string;
  orderId: string;
  storeName: string;
  description: string;
  email: string;
}): Promise<PaymentWindowResult> => {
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
        handler: () => resolve(PAYMENT_WINDOW_RESULT.PAID),
        modal: { ondismiss: () => resolve(PAYMENT_WINDOW_RESULT.CLOSED) },
      }).open();
    });
  } catch {
    // A blocked or broken script, most likely. Kataar itself has answered, so it is not to blame
    return PAYMENT_WINDOW_RESULT.UNOPENED;
  }
};
