import { type ValueOf, valuesOf } from '@kataar/shared';

export const LEDGER_ACCOUNT = {
  // Money a payment gateway has collected for us and not yet settled to our bank (an asset).
  GATEWAY_CLEARING: 'gateway_clearing',
  // What we owe the organizer for tickets sold (a liability).
  ORGANIZER_PAYABLE: 'organizer_payable',
  // Kataar's fee, charged to the organizer (income).
  PLATFORM_FEE_REVENUE: 'platform_fee_revenue',
  // GST collected on that fee, owed to the government (a liability).
  GST_PAYABLE: 'gst_payable',
  // Kataar's booking fee, charged to the buyer on top of the price (income).
  BOOKING_FEE_REVENUE: 'booking_fee_revenue',
  // GST collected on the booking fee (a liability). Apart from the other, which the organizer can claim back.
  BOOKING_FEE_GST_PAYABLE: 'booking_fee_gst_payable',
  // Money owed back to buyers for refunds not yet paid out by the gateway (a liability).
  REFUNDS_PAYABLE: 'refunds_payable',
} as const;
export type LedgerAccount = ValueOf<typeof LEDGER_ACCOUNT>;
export const LEDGER_ACCOUNTS = valuesOf(LEDGER_ACCOUNT);

export const JOURNAL_ENTRY_KIND = {
  // A captured payment that became a booking.
  SALE: 'sale',
  // What the buyer of that booking paid on top of its price. An entry of its own: it is no part of the organizer's sale.
  BOOKING_FEE: 'booking_fee',
  // A sold booking being refunded: what the sale credited is now owed back to the buyer.
  SALE_REVERSAL: 'sale_reversal',
  // The booking fee of a sold booking being refunded, owed back to the buyer with the rest.
  BOOKING_FEE_REVERSAL: 'booking_fee_reversal',
  // A captured payment that could not become a booking (paid too late, seats lost): owed back to the buyer.
  PAYMENT_TO_REFUND: 'payment_to_refund',
  // The gateway paid a refund out to the buyer.
  REFUND: 'refund',
  // The buyer's bank sent a paid refund back: it is owed to them again.
  REFUND_RETURNED: 'refund_returned',
  // An organizer's share was sent to their bank account.
  PAYOUT: 'payout',
  // A payout did not leave, so the organizer is owed it again.
  PAYOUT_RETURNED: 'payout_returned',
} as const;
export type JournalEntryKind = ValueOf<typeof JOURNAL_ENTRY_KIND>;
export const JOURNAL_ENTRY_KINDS = valuesOf(JOURNAL_ENTRY_KIND);

/** The highest fee an organizer can be charged, 20%, so fee plus GST can never exceed the ticket price. */
export const MAX_PLATFORM_FEE_BPS = 2000;
