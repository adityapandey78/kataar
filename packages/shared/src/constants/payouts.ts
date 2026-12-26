import { valuesOf } from '../helpers/values-of.ts';
import type { ValueOf } from '../types/helpers.ts';

export const PAYOUT_ACCOUNT_STATUS = {
  CHECKING: 'checking',
  ACTIVE: 'active',
  NEEDS_ATTENTION: 'needs_attention',
} as const;
export type PayoutAccountStatus = ValueOf<typeof PAYOUT_ACCOUNT_STATUS>;
export const PAYOUT_ACCOUNT_STATUSES = valuesOf(PAYOUT_ACCOUNT_STATUS);

export const PAYOUT_STATUS = {
  PENDING: 'pending',
  SENT: 'sent',
  PAID: 'paid',
  // It never left. The money is part of the next payout.
  FAILED: 'failed',
} as const;
export type PayoutStatus = ValueOf<typeof PAYOUT_STATUS>;
export const PAYOUT_STATUSES = valuesOf(PAYOUT_STATUS);

/** The names are the payment provider's. */
export const BUSINESS_TYPE = {
  INDIVIDUAL: 'individual',
  PROPRIETORSHIP: 'proprietorship',
  PARTNERSHIP: 'partnership',
  LLP: 'llp',
  PRIVATE_LIMITED: 'private_limited',
  PUBLIC_LIMITED: 'public_limited',
  TRUST: 'trust',
  SOCIETY: 'society',
  NGO: 'ngo',
  EDUCATIONAL_INSTITUTES: 'educational_institutes',
  NOT_YET_REGISTERED: 'not_yet_registered',
  OTHER: 'other',
} as const;
export type BusinessType = ValueOf<typeof BUSINESS_TYPE>;
export const BUSINESS_TYPES = valuesOf(BUSINESS_TYPE);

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
