import { describe, expect, it } from 'vitest';
import {
  assertNotPaidThroughKataar,
  boxOfficePayment,
} from '@/modules/inventory/domain/box-office.js';
import { errorCode } from '@test/unit/domain-error.js';

describe('a sale at the box office', () => {
  it.each([
    [50_000, 'cash', { totalMinor: 50_000, paidBy: 'cash' }],
    [50_000, 'free', { totalMinor: 0, paidBy: 'free' }],
    // Nobody can have paid for it
    [0, 'upi', { totalMinor: 0, paidBy: 'free' }],
    // As programs did it before the way could be said
    [50_000, null, { totalMinor: 50_000, paidBy: null }],
  ] as const)('of places for %i, paid by %s', (held, paidBy, taken) => {
    expect(boxOfficePayment(held, paidBy)).toEqual(taken);
  });

  it('is cancelled here only when its money never came through Kataar', () => {
    expect(errorCode(() => assertNotPaidThroughKataar({ checkoutId: 'c' }))).toBe(
      'order.paid_through_kataar',
    );
    expect(() => assertNotPaidThroughKataar({ checkoutId: null })).not.toThrow();
  });
});
