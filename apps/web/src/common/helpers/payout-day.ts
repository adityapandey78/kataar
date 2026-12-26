import { DAY_MS, endOf, PAYOUT_DELAY_DAYS } from '@kataar/shared';
import { INDIA_TIME_ZONE } from '@/common/constants/time';
import { formatDay } from '@/common/helpers/format';
import type { EventPeriod } from '@/common/types/helpers';

/** Payouts are made by the clock in India. */
export const formatPayoutDay = (iso: string) => formatDay(iso, INDIA_TIME_ZONE);

/** The API holds to the same rule. */
export const payoutAvailableFrom = (event: EventPeriod) =>
  new Date(Date.parse(endOf(event)) + PAYOUT_DELAY_DAYS * DAY_MS).toISOString();
