import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAX_PLATFORM_FEE_BPS } from '@/common/constants/ledger.js';
import {
  assertBalanced,
  bookingFeePostings,
  bookingFeeReversalPostings,
  paymentToRefundPostings,
  refundPaidPostings,
  salePostings,
  saleReversalPostings,
  splitSale,
} from '@/modules/ledger/domain/postings.js';
import type { Posting } from '@/modules/ledger/types/domain.js';

const anyTotal = fc.integer({ min: 1, max: Number.MAX_SAFE_INTEGER });
const anyFeeBps = fc.integer({ min: 0, max: MAX_PLATFORM_FEE_BPS });

describe('splitSale', () => {
  it("takes Kataar's fee and 18% GST on that fee out of the organizer's share", () => {
    // ₹2,500.00 at a 2% fee: fee ₹50.00, GST ₹9.00, organizer gets ₹2,441.00.
    expect(splitSale(250_000, 200)).toEqual({
      feeMinor: 5000,
      gstMinor: 900,
      payableMinor: 244_100,
    });
  });

  it('rounds the fee and the GST half up, to the nearest paisa', () => {
    // 2% of 25 paise is 0.5 paise: rounds up to 1. GST on 1 paisa is 0.18 paise: rounds down to 0.
    expect(splitSale(25, 200)).toEqual({ feeMinor: 1, gstMinor: 0, payableMinor: 24 });
    // 2% of 24 paise is 0.48 paise: rounds down to 0.
    expect(splitSale(24, 200)).toEqual({ feeMinor: 0, gstMinor: 0, payableMinor: 24 });
  });

  it('charges nothing at a zero fee', () => {
    expect(splitSale(99_900, 0)).toEqual({ feeMinor: 0, gstMinor: 0, payableMinor: 99_900 });
  });

  it('accounts for every paisa: fee + GST + payable is always the price of the sale, none of them negative', () => {
    fc.assert(
      fc.property(anyTotal, anyFeeBps, (total, feeBps) => {
        const { feeMinor, gstMinor, payableMinor } = splitSale(total, feeBps);
        expect(BigInt(feeMinor) + BigInt(gstMinor) + BigInt(payableMinor)).toBe(BigInt(total));
        expect(Math.min(feeMinor, gstMinor, payableMinor)).toBeGreaterThanOrEqual(0);
      }),
    );
  });

  it.each([
    ['a zero total', 0, 200],
    ['a negative total', -100, 200],
    ['a fractional total', 10.5, 200],
    ['a total beyond safe integers', Number.MAX_SAFE_INTEGER + 1, 200],
    ['a negative fee', 1000, -1],
    ['a fee above the cap', 1000, MAX_PLATFORM_FEE_BPS + 1],
    ['a fractional fee', 1000, 2.5],
  ])('refuses %s', (_case, total, feeBps) => {
    expect(() => splitSale(total, feeBps)).toThrow(RangeError);
  });
});

describe('salePostings', () => {
  it('records the payment as owed by the gateway, and splits it between organizer, Kataar and the tax office', () => {
    expect(salePostings(250_000, 200)).toEqual([
      { account: 'gateway_clearing', amountMinor: 250_000 },
      { account: 'organizer_payable', amountMinor: -244_100 },
      { account: 'platform_fee_revenue', amountMinor: -5000 },
      { account: 'gst_payable', amountMinor: -900 },
    ]);
  });

  it('leaves out zero lines, so a fee-free sale has just two', () => {
    expect(salePostings(99_900, 0)).toEqual([
      { account: 'gateway_clearing', amountMinor: 99_900 },
      { account: 'organizer_payable', amountMinor: -99_900 },
    ]);
  });

  it('always balances', () => {
    fc.assert(
      fc.property(anyTotal, anyFeeBps, (total, feeBps) => {
        expect(() => assertBalanced(salePostings(total, feeBps))).not.toThrow();
      }),
    );
  });
});

describe('bookingFeePostings', () => {
  it("splits what the buyer paid on top into Kataar's income and the GST in it", () => {
    // ₹88.50 on a ₹2,500 ticket: ₹75.00 is the fee, ₹13.50 the GST
    expect(bookingFeePostings(8_850)).toEqual([
      { account: 'gateway_clearing', amountMinor: 8_850 },
      { account: 'booking_fee_revenue', amountMinor: -7_500 },
      { account: 'booking_fee_gst_payable', amountMinor: -1_350 },
    ]);
  });

  it('leaves out GST that rounds to nothing', () => {
    expect(bookingFeePostings(1)).toEqual([
      { account: 'gateway_clearing', amountMinor: 1 },
      { account: 'booking_fee_revenue', amountMinor: -1 },
    ]);
  });

  it('always balances', () => {
    fc.assert(
      fc.property(anyTotal, (fee) => {
        expect(() => assertBalanced(bookingFeePostings(fee))).not.toThrow();
      }),
    );
  });
});

/** Each account's balance after posting all the entries. */
const balances = (...entries: Posting[][]): Map<string, number> => {
  const totals = new Map<string, number>();
  for (const posting of entries.flat()) {
    totals.set(posting.account, (totals.get(posting.account) ?? 0) + posting.amountMinor);
  }
  return totals;
};
const allZero = (totals: Map<string, number>) =>
  [...totals.values()].every((balance) => balance === 0);

describe('refund entries', () => {
  it('reverses a sale into money owed back to the buyer, taking back the fee and its GST too', () => {
    expect(saleReversalPostings(250_000, 200)).toEqual([
      { account: 'refunds_payable', amountMinor: -250_000 },
      { account: 'organizer_payable', amountMinor: 244_100 },
      { account: 'platform_fee_revenue', amountMinor: 5000 },
      { account: 'gst_payable', amountMinor: 900 },
    ]);
  });

  it('records a payment that cannot become a sale as owed back to the buyer', () => {
    expect(paymentToRefundPostings(99_900)).toEqual([
      { account: 'gateway_clearing', amountMinor: 99_900 },
      { account: 'refunds_payable', amountMinor: -99_900 },
    ]);
  });

  it('records a paid-out refund as leaving the gateway', () => {
    expect(refundPaidPostings(99_900)).toEqual([
      { account: 'refunds_payable', amountMinor: 99_900 },
      { account: 'gateway_clearing', amountMinor: -99_900 },
    ]);
  });

  it('leaves every account at zero after a sale is refunded in full, booking fee included', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1_000_000_000_000 }),
        anyFeeBps,
        fc.integer({ min: 1, max: 1_000_000_000 }),
        (total, feeBps, bookingFee) => {
          const entries = [
            salePostings(total, feeBps),
            bookingFeePostings(bookingFee),
            saleReversalPostings(total, feeBps),
            bookingFeeReversalPostings(bookingFee),
            refundPaidPostings(total + bookingFee),
          ];
          for (const entry of entries) {
            expect(() => assertBalanced(entry)).not.toThrow();
          }
          expect(allZero(balances(...entries))).toBe(true);
        },
      ),
    );
  });

  it('leaves every account at zero after a payment that could not become a sale is refunded', () => {
    fc.assert(
      fc.property(anyTotal, (total) => {
        const entries = [paymentToRefundPostings(total), refundPaidPostings(total)];
        for (const entry of entries) {
          expect(() => assertBalanced(entry)).not.toThrow();
        }
        expect(allZero(balances(...entries))).toBe(true);
      }),
    );
  });

  it('shows money still owed to the buyer while a refund is on its way', () => {
    expect(
      balances(salePostings(1000, 0), saleReversalPostings(1000, 0)).get('refunds_payable'),
    ).toBe(-1000);
  });
});

describe('assertBalanced', () => {
  it.each<[string, Posting[]]>([
    ['an empty entry', []],
    ['a single line', [{ account: 'gateway_clearing', amountMinor: 0 }]],
    [
      'lines that do not sum to zero',
      [
        { account: 'gateway_clearing', amountMinor: 100 },
        { account: 'organizer_payable', amountMinor: -99 },
      ],
    ],
    [
      'a zero line',
      [
        { account: 'gateway_clearing', amountMinor: 100 },
        { account: 'organizer_payable', amountMinor: -100 },
        { account: 'gst_payable', amountMinor: 0 },
      ],
    ],
    [
      'a fractional amount',
      [
        { account: 'gateway_clearing', amountMinor: 0.5 },
        { account: 'organizer_payable', amountMinor: -0.5 },
      ],
    ],
  ])('rejects %s', (_case, postings) => {
    expect(() => assertBalanced(postings)).toThrow(/journal entry/);
  });

  it('accepts lines that sum to zero', () => {
    expect(() =>
      assertBalanced([
        { account: 'gateway_clearing', amountMinor: 1 },
        { account: 'organizer_payable', amountMinor: -1 },
      ]),
    ).not.toThrow();
  });
});
