import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { asBuyerPays, bookingFeeOn, dearestWithin } from '../booking-fee.ts';

const anyPrice = fc.integer({ min: 0, max: 1_000_000_000_000 });

describe('bookingFeeOn', () => {
  it.each([
    ['₹2,500', 250_000, 8_850],
    ['₹399', 39_900, 1_412],
    ['₹999', 99_900, 3_536],
    ['a free ticket', 0, 0],
    // 3.54% of 14 paise is 0.4956 and of 15 paise 0.531
    ['14 paise, rounded down', 14, 0],
    ['15 paise, rounded up', 15, 1],
  ])('is 3%% and the GST on it: %s', (_case, price, fee) => {
    expect(bookingFeeOn(price)).toBe(fee);
  });

  it('is exact where a floating point number would not be', () => {
    expect(bookingFeeOn(9_007_199_254_740_991)).toBe(318_854_853_617_831);
  });
});

it('a buyer reads the full price, and which part of it is the fee', () => {
  expect(asBuyerPays(39_900)).toEqual({ priceMinor: 41_312, bookingFeeMinor: 1_412 });
});

describe('dearestWithin', () => {
  it('finds the dearest price that costs no more than this with the fee, and never one paisa less', () => {
    fc.assert(
      fc.property(anyPrice, (most) => {
        const price = dearestWithin(most);
        expect(asBuyerPays(price).priceMinor).toBeLessThanOrEqual(most);
        expect(asBuyerPays(price + 1).priceMinor).toBeGreaterThan(most);
      }),
    );
  });

  it('leaves only free tickets for nothing', () => {
    expect(dearestWithin(0)).toBe(0);
  });
});
