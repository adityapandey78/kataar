import { addMilliseconds } from 'date-fns';
import {
  DAY_MS,
  HOUR_MS,
  MIN_PAYOUT_MINOR,
  PAYOUT_ACCOUNT_STATUS,
  PAYOUT_COOLING_HOURS,
  PAYOUT_DELAY_DAYS,
  type PayoutAccountStatus,
} from '@kataar/shared';
import type { EventShare } from '@/modules/payouts/types/domain.js';

const DELAY_MS = PAYOUT_DELAY_DAYS * DAY_MS;

/** `overAt` is the latest end that the event has ever had. */
export const payableAt = (overAt: Date): Date => addMilliseconds(overAt, DELAY_MS);

export const isDue = (overAt: Date, now: Date): boolean => payableAt(overAt) <= now;

/** New bank details: nothing may leave yet, not even a payout that was written down before they changed. */
export const isCooling = ({ changedAt }: { changedAt: Date }, now: Date): boolean =>
  now.getTime() - changedAt.getTime() < PAYOUT_COOLING_HOURS * HOUR_MS;

export const canReceive = (
  account: { status: PayoutAccountStatus; changedAt: Date },
  now: Date,
): boolean => account.status === PAYOUT_ACCOUNT_STATUS.ACTIVE && !isCooling(account, now);

/**
 * What to pay for the events that are due. An event refunded after its payout owes money back, which the others make up
 * for. Null when too little is left: it waits for the next event.
 */
export const payoutFor = (
  shares: EventShare[],
): { amountMinor: number; lines: EventShare[] } | null => {
  const lines = shares.filter(({ amountMinor }) => amountMinor !== 0);
  const amountMinor = lines.reduce((sum, line) => sum + line.amountMinor, 0);
  return amountMinor < MIN_PAYOUT_MINOR ? null : { amountMinor, lines };
};
