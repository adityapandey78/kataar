/**
 * Double-entry rules. Every journal entry is a list of postings that sums to zero: debits are positive, credits
 * negative. Amounts are integer minor units (paise, cents); arithmetic runs in BigInt so nothing is ever rounded
 * except where a rule says so.
 */

import { GST_ON_FEES_BPS } from '@kataar/shared';
import {
  LEDGER_ACCOUNT,
  type LedgerAccount,
  MAX_PLATFORM_FEE_BPS,
} from '@/common/constants/ledger.js';

export interface Posting {
  account: LedgerAccount;
  amountMinor: number;
}

const GST_BPS = BigInt(GST_ON_FEES_BPS);
const BPS = 10_000n;

/** `amount × bps / whole`, rounded half up. */
const percentOf = (amount: bigint, bps: bigint, whole = BPS) => (amount * bps + whole / 2n) / whole;

export interface SaleSplit {
  feeMinor: number;
  gstMinor: number;
  payableMinor: number;
}

/** How the price of a sale divides: Kataar's fee and the GST on it come out of the organizer's share. */
export const splitSale = (totalMinor: number, feeBps: number): SaleSplit => {
  if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0) {
    throw new RangeError(`Invalid sale total ${totalMinor}`);
  }
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > MAX_PLATFORM_FEE_BPS) {
    throw new RangeError(`Invalid fee ${feeBps} bps`);
  }

  const total = BigInt(totalMinor);
  const fee = percentOf(total, BigInt(feeBps));
  const gst = percentOf(fee, GST_BPS);
  return { feeMinor: Number(fee), gstMinor: Number(gst), payableMinor: Number(total - fee - gst) };
};

/** The journal entry for the price of a sale, without the booking fee. Zero lines are left out. */
export const salePostings = (totalMinor: number, feeBps: number): Posting[] => {
  const { feeMinor, gstMinor, payableMinor } = splitSale(totalMinor, feeBps);
  const postings: Posting[] = [
    { account: LEDGER_ACCOUNT.GATEWAY_CLEARING, amountMinor: totalMinor },
    { account: LEDGER_ACCOUNT.ORGANIZER_PAYABLE, amountMinor: -payableMinor },
    { account: LEDGER_ACCOUNT.PLATFORM_FEE_REVENUE, amountMinor: -feeMinor },
    { account: LEDGER_ACCOUNT.GST_PAYABLE, amountMinor: -gstMinor },
  ];
  return postings.filter((posting) => posting.amountMinor !== 0);
};

/** What the buyer paid on top of the price, GST included: Kataar's, and nothing of the organizer's. */
export const bookingFeePostings = (bookingFeeMinor: number): Posting[] => {
  const gst = Number(percentOf(BigInt(bookingFeeMinor), GST_BPS, BPS + GST_BPS));
  const postings: Posting[] = [
    { account: LEDGER_ACCOUNT.GATEWAY_CLEARING, amountMinor: bookingFeeMinor },
    { account: LEDGER_ACCOUNT.BOOKING_FEE_REVENUE, amountMinor: gst - bookingFeeMinor },
    { account: LEDGER_ACCOUNT.BOOKING_FEE_GST_PAYABLE, amountMinor: -gst },
  ];
  return postings.filter((posting) => posting.amountMinor !== 0);
};

/**
 * Undoes what a payment credited: every line is debited back, and the buyer's money becomes owed to them
 * (`refunds_payable`) until the gateway pays the refund out.
 */
const owedBack = (postings: Posting[]): Posting[] =>
  postings.map(({ account, amountMinor }) => ({
    account: account === LEDGER_ACCOUNT.GATEWAY_CLEARING ? LEDGER_ACCOUNT.REFUNDS_PAYABLE : account,
    amountMinor: -amountMinor,
  }));

export const saleReversalPostings = (totalMinor: number, feeBps: number): Posting[] =>
  owedBack(salePostings(totalMinor, feeBps));
export const bookingFeeReversalPostings = (bookingFeeMinor: number): Posting[] =>
  owedBack(bookingFeePostings(bookingFeeMinor));

/** A captured payment that cannot become a sale: the gateway holds it, and it is owed back to the buyer. */
export const paymentToRefundPostings = (totalMinor: number): Posting[] => {
  return [
    { account: LEDGER_ACCOUNT.GATEWAY_CLEARING, amountMinor: totalMinor },
    { account: LEDGER_ACCOUNT.REFUNDS_PAYABLE, amountMinor: -totalMinor },
  ];
};

/** The gateway paid a refund out: nothing is owed to the buyer any more, and the gateway holds that much less. */
export const refundPaidPostings = (totalMinor: number): Posting[] => {
  return [
    { account: LEDGER_ACCOUNT.REFUNDS_PAYABLE, amountMinor: totalMinor },
    { account: LEDGER_ACCOUNT.GATEWAY_CLEARING, amountMinor: -totalMinor },
  ];
};

/** The buyer's bank sent a refund back: the gateway holds the money again, and it is owed to the buyer again. */
export const refundReturnedPostings = (totalMinor: number): Posting[] => {
  return paymentToRefundPostings(totalMinor);
};

/** An organizer's share leaves for their bank account: we owe them less, and the gateway holds that much less. */
export const payoutPostings = (amountMinor: number): Posting[] => {
  return [
    { account: LEDGER_ACCOUNT.ORGANIZER_PAYABLE, amountMinor },
    { account: LEDGER_ACCOUNT.GATEWAY_CLEARING, amountMinor: -amountMinor },
  ];
};

/** A payout did not leave: undoes `payoutPostings`. */
export const payoutReturnedPostings = (amountMinor: number): Posting[] => {
  return payoutPostings(amountMinor).map(({ account, amountMinor: minor }) => ({
    account,
    amountMinor: -minor,
  }));
};

/** Throws unless the entry has at least two non-zero integer lines that sum to zero. A failure here is a bug. */
export const assertBalanced = (postings: Posting[]): void => {
  if (postings.length < 2) {
    throw new Error('A journal entry needs at least two lines');
  }
  if (
    postings.some(
      (posting) => !Number.isSafeInteger(posting.amountMinor) || posting.amountMinor === 0,
    )
  ) {
    throw new Error('A journal entry line must be a non-zero whole amount');
  }
  const total = postings.reduce((sum, posting) => sum + BigInt(posting.amountMinor), 0n);
  if (total !== 0n) {
    throw new Error(`Unbalanced journal entry: lines sum to ${total}`);
  }
};
