import { PAYOUT_DELAY_DAYS } from '@kataar/shared';
import { formatDay } from '@/common/helpers/format';

/** Payouts are made by the clock in India. */
export const PAYOUT_ZONE = 'Asia/Kolkata';
const DAY_MS = 86_400_000;

export const payoutDay = (iso: string) => formatDay(iso, PAYOUT_ZONE);

/** From when the money for an event may leave. The API holds to the same rule. */
export const leavesFrom = (startsAt: string) => new Date(Date.parse(startsAt) + PAYOUT_DELAY_DAYS * DAY_MS).toISOString();
