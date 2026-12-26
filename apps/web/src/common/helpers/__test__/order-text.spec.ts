import { describe, expect, it } from 'vitest';
import { firstSaleNews } from '@/common/helpers/order-text';

const sold = { status: 'sold', refundRefused: false, tickets: 1 } as const;

describe('the first sale', () => {
  it('is worth a word while it is the only one', () => {
    expect(firstSaleNews([sold])).toBe('first ticket is out');
    expect(firstSaleNews([{ ...sold, tickets: 3 }])).toBe('first tickets are out');
    expect(firstSaleNews([])).toBeNull();
    expect(firstSaleNews([sold, sold])).toBeNull();
  });

  it('is not celebrated while its money goes back', () => {
    expect(firstSaleNews([{ ...sold, status: 'refunding' }])).toBeNull();
    expect(firstSaleNews([{ ...sold, status: 'refunded' }])).toBeNull();
    expect(firstSaleNews([{ ...sold, status: 'refunding', refundRefused: true }])).toBeNull();
  });
});
