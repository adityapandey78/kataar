export const LEDGER_ACCOUNTS = [
  // Money a payment gateway has collected for us and not yet settled to our bank (an asset).
  'gateway_clearing',
  // What we owe the organizer for tickets sold (a liability).
  'organizer_payable',
  // Kataar's fee, charged to the organizer (income).
  'platform_fee_revenue',
  // GST collected on that fee, owed to the government (a liability).
  'gst_payable',
  // Kataar's booking fee, charged to the buyer on top of the price (income).
  'booking_fee_revenue',
  // GST collected on the booking fee (a liability). Apart from the other, which the organizer can claim back.
  'booking_fee_gst_payable',
  // Money owed back to buyers for refunds not yet paid out by the gateway (a liability).
  'refunds_payable',
] as const;
export type LedgerAccount = (typeof LEDGER_ACCOUNTS)[number];

export const JOURNAL_ENTRY_KINDS = [
  // A captured payment that became a booking.
  'sale',
  // What the buyer of that booking paid on top of its price. An entry of its own: it is no part of the organizer's sale.
  'booking_fee',
  // A sold booking being refunded: what the sale credited is now owed back to the buyer.
  'sale_reversal',
  // The booking fee of a sold booking being refunded, owed back to the buyer with the rest.
  'booking_fee_reversal',
  // A captured payment that could not become a booking (paid too late, seats lost): owed back to the buyer.
  'payment_to_refund',
  // The gateway paid a refund out to the buyer.
  'refund',
  // The buyer's bank sent a paid refund back: it is owed to them again.
  'refund_returned',
  // An organizer's share was sent to their bank account.
  'payout',
  // A payout did not leave, so the organizer is owed it again.
  'payout_returned',
] as const;
export type JournalEntryKind = (typeof JOURNAL_ENTRY_KINDS)[number];

/** The highest fee an organizer can be charged, 20%, so fee plus GST can never exceed the ticket price. */
export const MAX_PLATFORM_FEE_BPS = 2000;
