/** Only `pnpm demo` sets the variable, to open its own test window instead. */
const SCRIPT_URL = process.env.NEXT_PUBLIC_RAZORPAY_SCRIPT_URL ?? 'https://checkout.razorpay.com/v1/checkout.js';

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

function loadScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.addEventListener('load', () => resolve());
    script.addEventListener('error', () => {
      script.remove(); // so another try loads it again
      reject(new Error('Razorpay could not be loaded'));
    });
    document.head.append(script);
  });
}

/**
 * Opens Razorpay's payment window. Resolves `paid` when Razorpay says so, `closed`, or `unopened` when there was no window to pay in.
 * None is proof: the tickets come from Razorpay's signed webhook to the API, which the checkout page waits for.
 */
export async function payWithRazorpay(payment: { keyId: string; orderId: string; storeName: string; description: string; email: string }): Promise<'paid' | 'closed' | 'unopened'> {
  try {
    await loadScript();
    return await new Promise((resolve) => {
      new window.Razorpay!({
        key: payment.keyId,
        order_id: payment.orderId,
        name: payment.storeName,
        description: payment.description,
        prefill: { email: payment.email },
        handler: () => resolve('paid'),
        modal: { ondismiss: () => resolve('closed') },
      }).open();
    });
  } catch {
    // A blocked or broken script, most likely. Kataar itself has answered, so it is not to blame
    return 'unopened';
  }
}
