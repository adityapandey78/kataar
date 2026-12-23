import { describe, expect, it } from 'vitest';
import { firstSale } from '@/common/helpers/order-words';

const sold = { status: 'sold', refundRefused: false, tickets: 1 } as const;

describe('the first sale', () => {
  it('is worth a word while it is the only one', () => {
    expect(firstSale([sold])).toBe('first ticket is out');
    expect(firstSale([{ ...sold, tickets: 3 }])).toBe('first tickets are out');
    expect(firstSale([])).toBeNull();
    expect(firstSale([sold, sold])).toBeNull();
  });

  it('is not celebrated while its money goes back', () => {
    expect(firstSale([{ ...sold, status: 'refunding' }])).toBeNull();
    expect(firstSale([{ ...sold, status: 'refunded' }])).toBeNull();
    expect(firstSale([{ ...sold, status: 'refunding', refundRefused: true }])).toBeNull();
  });
});
