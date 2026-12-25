import { addMilliseconds } from 'date-fns';
import { sumBy } from 'es-toolkit';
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
const COOLING_MS = PAYOUT_COOLING_HOURS * HOUR_MS;

/** What a cancelled event has earned is on its way back to the buyers, also while some of its refunds are still to be written down. */
export const isOwed = (amountMinor: number, wasCancelled: boolean): boolean =>
  wasCancelled ? amountMinor < 0 : amountMinor !== 0;

/** `overAt` is the latest end that the event has ever had. */
export const getPayableAt = (overAt: Date): Date => addMilliseconds(overAt, DELAY_MS);

export const isPayoutDue = (overAt: Date, now: Date): boolean => getPayableAt(overAt) <= now;

/** New bank details: nothing may leave yet, not even a payout that was written down before they changed. */
export const isCoolingDown = ({ changedAt }: { changedAt: Date }, now: Date): boolean =>
  now < addMilliseconds(changedAt, COOLING_MS);

export const canReceivePayout = (
  account: { status: PayoutAccountStatus; changedAt: Date },
  now: Date,
): boolean => account.status === PAYOUT_ACCOUNT_STATUS.ACTIVE && !isCoolingDown(account, now);

/**
 * What to pay for the events that are due. An event refunded after its payout owes money back, which the others make up
 * for. Null when too little is left: it waits for the next event.
 */
export const calculatePayout = (
  shares: EventShare[],
): { amountMinor: number; lines: EventShare[] } | null => {
  const lines = shares.filter(({ amountMinor }) => amountMinor !== 0);
  const amountMinor = sumBy(lines, (line) => line.amountMinor);
  return amountMinor < MIN_PAYOUT_MINOR ? null : { amountMinor, lines };
};
