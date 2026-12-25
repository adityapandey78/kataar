import { endOf, PAYOUT_DELAY_DAYS } from '@kataar/shared';
import { formatDay } from '@/common/helpers/format';

/** Payouts are made by the clock in India. */
export const PAYOUT_ZONE = 'Asia/Kolkata';
const DAY_MS = 86_400_000;

export const payoutDay = (iso: string) => formatDay(iso, PAYOUT_ZONE);

/** From when the money for an event may leave. The API holds to the same rule. */
export const leavesFrom = (event: { startsAt: string; endsAt: string | null }) =>
  new Date(Date.parse(endOf(event)) + PAYOUT_DELAY_DAYS * DAY_MS).toISOString();
