/**
 * Double-entry rules. Every journal entry is a list of postings that sums to zero: debits are positive, credits
 * negative. Amounts are integer minor units (paise, cents); arithmetic runs in BigInt so nothing is ever rounded
 * except where a rule says so.
 */

export const LEDGER_ACCOUNTS = [
  // Money a payment gateway has collected for us and not yet settled to our bank (an asset).
  'gateway_clearing',
  // What we owe the organizer for tickets sold (a liability).
  'organizer_payable',
  // Kataar's fee, charged to the organizer (income).
  'platform_fee_revenue',
  // GST collected on Kataar's fee, owed to the government (a liability).
  'gst_payable',
  // Money owed back to buyers for refunds not yet paid out by the gateway (a liability).
  'refunds_payable',
] as const;
export type LedgerAccount = (typeof LEDGER_ACCOUNTS)[number];

export const JOURNAL_ENTRY_KINDS = [
  // A captured payment that became a booking.
  'sale',
  // A sold booking being refunded: what the sale credited is now owed back to the buyer.
  'sale_reversal',
  // A captured payment that could not become a booking (paid too late, seats lost): owed back to the buyer.
  'payment_to_refund',
  // The gateway paid a refund out to the buyer.
  'refund',
] as const;
export type JournalEntryKind = (typeof JOURNAL_ENTRY_KINDS)[number];

export interface Posting {
  account: LedgerAccount;
  amountMinor: number;
}

/** GST on Kataar's fee: 18% on online platform services. */
const GST_ON_FEE_BPS = 1800n;
/** The highest fee an organizer can be charged, 20%, so fee plus GST can never exceed the ticket price. */
export const MAX_PLATFORM_FEE_BPS = 2000;
const BPS = 10_000n;

/** `amount × bps / 10,000`, rounded half up. */
const percentOf = (amount: bigint, bps: bigint) => (amount * bps + BPS / 2n) / BPS;

export interface SaleSplit {
  feeMinor: number;
  gstMinor: number;
  payableMinor: number;
}

/** How a buyer's payment divides: Kataar's fee and the GST on it come out of the organizer's share. */
export function splitSale(totalMinor: number, feeBps: number): SaleSplit {
  if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0) throw new RangeError(`Invalid sale total ${totalMinor}`);
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > MAX_PLATFORM_FEE_BPS) throw new RangeError(`Invalid fee ${feeBps} bps`);

  const total = BigInt(totalMinor);
  const fee = percentOf(total, BigInt(feeBps));
  const gst = percentOf(fee, GST_ON_FEE_BPS);
  return { feeMinor: Number(fee), gstMinor: Number(gst), payableMinor: Number(total - fee - gst) };
}

/** The journal entry for a captured payment. Zero lines are left out. */
export function salePostings(totalMinor: number, feeBps: number): Posting[] {
  const { feeMinor, gstMinor, payableMinor } = splitSale(totalMinor, feeBps);
  const postings: Posting[] = [
    { account: 'gateway_clearing', amountMinor: totalMinor },
    { account: 'organizer_payable', amountMinor: -payableMinor },
    { account: 'platform_fee_revenue', amountMinor: -feeMinor },
    { account: 'gst_payable', amountMinor: -gstMinor },
  ];
  return postings.filter((posting) => posting.amountMinor !== 0);
}

/**
 * Undoes a sale: every line the sale credited is debited back, and the buyer's money becomes owed to them
 * (`refunds_payable`) until the gateway pays the refund out.
 */
export function saleReversalPostings(totalMinor: number, feeBps: number): Posting[] {
  return salePostings(totalMinor, feeBps).map((posting) =>
    posting.account === 'gateway_clearing'
      ? { account: 'refunds_payable', amountMinor: -posting.amountMinor }
      : { account: posting.account, amountMinor: -posting.amountMinor },
  );
}

/** A captured payment that cannot become a sale: the gateway holds it, and it is owed back to the buyer. */
export function paymentToRefundPostings(totalMinor: number): Posting[] {
  return [
    { account: 'gateway_clearing', amountMinor: totalMinor },
    { account: 'refunds_payable', amountMinor: -totalMinor },
  ];
}

/** The gateway paid a refund out: nothing is owed to the buyer any more, and the gateway holds that much less. */
export function refundPaidPostings(totalMinor: number): Posting[] {
  return [
    { account: 'refunds_payable', amountMinor: totalMinor },
    { account: 'gateway_clearing', amountMinor: -totalMinor },
  ];
}

/** Throws unless the entry has at least two non-zero integer lines that sum to zero. A failure here is a bug. */
export function assertBalanced(postings: Posting[]): void {
  if (postings.length < 2) throw new Error('A journal entry needs at least two lines');
  if (postings.some((posting) => !Number.isSafeInteger(posting.amountMinor) || posting.amountMinor === 0)) {
    throw new Error('A journal entry line must be a non-zero whole amount');
  }
  const total = postings.reduce((sum, posting) => sum + BigInt(posting.amountMinor), 0n);
  if (total !== 0n) throw new Error(`Unbalanced journal entry: lines sum to ${total}`);
}
