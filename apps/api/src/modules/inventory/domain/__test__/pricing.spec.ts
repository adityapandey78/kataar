import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { errorCode } from '@test/unit/domain-error.js';
import { holdTotal } from '@/modules/inventory/domain/pricing.js';

describe('holdTotal', () => {
  it('adds price times quantity across lines, in minor units', () => {
    expect(
      holdTotal([
        { priceMinor: 250_000, currency: 'INR', quantity: 2 },
        { priceMinor: 99_900, currency: 'INR', quantity: 3 },
      ]),
    ).toEqual({ totalMinor: 799_700, bookingFeeMinor: 2 * 8_850 + 3 * 3_536, currency: 'INR' });
  });

  it('handles free tickets', () => {
    expect(holdTotal([{ priceMinor: 0, currency: 'INR', quantity: 4 }])).toEqual({
      totalMinor: 0,
      bookingFeeMinor: 0,
      currency: 'INR',
    });
  });

  it('rounds the booking fee on every ticket, so that the prices a buyer saw add up to what they pay', () => {
    // 3.54% of 15 paise is 0.53, so 1 for each. Of the sum, 45, it would be 1.59, so 2 for all
    expect(holdTotal([{ priceMinor: 15, currency: 'INR', quantity: 3 }]).bookingFeeMinor).toBe(3);
  });

  it('rejects an empty hold', () => {
    expect(errorCode(() => holdTotal([]))).toBe('pricing.empty');
  });

  it('rejects lines in different currencies', () => {
    expect(
      errorCode(() =>
        holdTotal([
          { priceMinor: 100, currency: 'INR', quantity: 1 },
          { priceMinor: 100, currency: 'USD', quantity: 1 },
        ]),
      ),
    ).toBe('pricing.mixed_currencies');
  });

  it('refuses a total too large to represent exactly', () => {
    expect(
      errorCode(() =>
        holdTotal([{ priceMinor: Number.MAX_SAFE_INTEGER, currency: 'INR', quantity: 2 }]),
      ),
    ).toBe('pricing.overflow');
  });

  it('refuses one that is too large only with the booking fee', () => {
    expect(
      errorCode(() =>
        holdTotal([{ priceMinor: Number.MAX_SAFE_INTEGER - 1, currency: 'INR', quantity: 1 }]),
      ),
    ).toBe('pricing.overflow');
  });

  it('is exact for any realistic basket', () => {
    const line = fc.record({
      priceMinor: fc.integer({ min: 0, max: 10_000_000 }),
      quantity: fc.integer({ min: 1, max: 50 }),
    });
    fc.assert(
      fc.property(fc.array(line, { minLength: 1, maxLength: 20 }), (lines) => {
        const expected = lines.reduce(
          (sum, l) => sum + BigInt(l.priceMinor) * BigInt(l.quantity),
          0n,
        );
        expect(BigInt(holdTotal(lines.map((l) => ({ ...l, currency: 'INR' }))).totalMinor)).toBe(
          expected,
        );
      }),
    );
  });
});
