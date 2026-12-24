/** Whether an organizer's bank account can be paid. */
export const PAYOUT_ACCOUNT_STATUSES = [
  // The payment provider is still looking at the details.
  'checking',
  'active',
  // The provider refuses to pay it until something is corrected.
  'needs_attention',
] as const;
export type PayoutAccountStatus = (typeof PAYOUT_ACCOUNT_STATUSES)[number];

export const PAYOUT_STATUSES = [
  // Written down, and being handed to the provider.
  'pending',
  // The provider has it and is paying the bank.
  'sent',
  // The bank has it.
  'paid',
  // It never left. The money is part of the next payout.
  'failed',
] as const;
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

/** What kind of business is paid. The names are the payment provider's. */
export const BUSINESS_TYPES = [
  'individual',
  'proprietorship',
  'partnership',
  'llp',
  'private_limited',
  'public_limited',
  'trust',
  'society',
  'ngo',
  'educational_institutes',
  'not_yet_registered',
  'other',
] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];

/** Payouts are in this currency only. */
export const PAYOUT_CURRENCY = 'INR';
/** An event is paid out this long after it ends (`endOf`), which leaves time to refund one that did not take place. */
export const PAYOUT_DELAY_DAYS = 2;
/** Nothing is paid for this long after bank details change, so a stolen login cannot redirect a payout unnoticed. */
export const PAYOUT_COOLING_HOURS = 24;
/** Razorpay's documents name both 1 and 100 rupees as its smallest transfer, so the larger one is safe. */
export const MIN_PAYOUT_MINOR = 100_00;

export const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const ACCOUNT_NUMBER_PATTERN = /^[0-9A-Z]{5,20}$/;
