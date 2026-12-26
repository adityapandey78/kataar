import { afterEach, expect, it, vi } from 'vitest';
import { NetworkError } from '@/common/services/api';
import { payWithRazorpay } from '@/modules/checkout/services/razorpay';
import type { RazorpayOptions } from '@/modules/checkout/types/services';

const pay = (open: (options: RazorpayOptions) => void) => {
  class Razorpay {
    constructor(private readonly options: RazorpayOptions) {}
    open() {
      open(this.options);
    }
  }
  vi.stubGlobal('window', { Razorpay });
  return payWithRazorpay({
    keyId: 'key',
    orderId: 'order',
    storeName: 'Indie Nights',
    description: 'Monsoon',
    email: 'asha@example.com',
  });
};
afterEach(() => vi.unstubAllGlobals());

it('tells a payment, a window that was closed and one that never opened apart', async () => {
  await expect(pay(({ handler }) => handler())).resolves.toBe(true);
  await expect(pay(({ modal }) => modal.ondismiss())).resolves.toBe(false);
  await expect(
    pay(() => {
      throw new Error('blocked');
    }),
  ).rejects.toBeInstanceOf(NetworkError);
});
