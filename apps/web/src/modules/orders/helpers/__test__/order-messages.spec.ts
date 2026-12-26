import { describe, expect, it } from 'vitest';
import type { OrderDetails } from '@/common/types/services';
import {
  formatOwedToBuyer,
  refundRefusedText,
  refundMessages,
} from '@/modules/orders/helpers/order-messages';

describe('what is said about a refund', () => {
  it('names the money on screen, and who gets it for those who listen', () => {
    expect(refundMessages({ money: '₹2,500', buyer: 'Asha', tickets: 2 }).success).toMatchObject({
      text: 'Refund on its way: ₹2,500',
      screenReaderText: '₹2,500 is on its way back to Asha. 2 tickets no longer work.',
    });
    expect(refundMessages({ money: '₹2,500', buyer: 'Asha', tickets: 1 }).success).toMatchObject({
      screenReaderText: '₹2,500 is on its way back to Asha. 1 ticket no longer works.',
    });
  });

  it('counts as owed only what was refused', () => {
    const refund = (status: 'failed' | 'pending' | 'refunded', amountMinor: number) =>
      ({ status, amountMinor }) as OrderDetails['refunds'][number];
    expect(
      formatOwedToBuyer({
        currency: 'INR',
        refunds: [
          refund('failed', 250_000),
          refund('pending', 90_000),
          refund('refunded', 10_000),
          refund('failed', 50),
        ],
      }),
    ).toBe('₹2,500.50');
  });

  it('tells whoever may not refund whom to ask', () => {
    expect(refundRefusedText('Razorpay', '₹2,500', true)).toContain(
      'We do not try again by ourselves',
    );
    expect(refundRefusedText('Razorpay', '₹2,500', false)).toContain(
      'Ask an owner, an admin, or someone in finance or support',
    );
  });
});
