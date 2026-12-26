import type { PayoutAccountStatus, PayoutStatus } from '../constants/payouts.ts';

/** Where an organizer is paid. The full account number and PAN are with the payment provider only. */
export interface PayoutAccount {
  status: PayoutAccountStatus;
  holderName: string;
  accountLast4: string;
  changedAt: Date;
}

export interface Payout {
  id: string;
  status: PayoutStatus;
  amountMinor: number;
  currency: string;
  /** The bank's own reference (UTR), to find the payment on a statement. Null until the bank has it. */
  bankReference: string | null;
  createdAt: Date;
  paidAt: Date | null;
  /** What each event added, or took away when its tickets were refunded after it had been paid out. */
  events: { id: string; name: string; amountMinor: number }[];
}

export interface PayoutsView {
  now: Date;
  account: PayoutAccount | null;
  /** What is still owed per event, soonest first. Negative after refunds that came later than its payout. Of a `stopped` event nothing is paid out until Kataar has settled the matter (`canPayOut`). */
  upcoming: {
    event: { id: string; name: string; startsAt: Date; timezone: string };
    amountMinor: number;
    payableAt: Date;
    stopped: boolean;
  }[];
  /** Newest first. */
  payouts: Payout[];
  /** The organizer's share of sales that payouts do not cover: taken through Stripe, or not in rupees. */
  elsewhere: { currency: string; amountMinor: number }[];
}
