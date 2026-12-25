import type { ValueOf } from '@kataar/shared';

export const PERIOD = {
  LAST_30_DAYS: 'last-30',
  LAST_7_DAYS: 'last-7',
  THIS_MONTH: 'this-month',
  LAST_MONTH: 'last-month',
} as const;
export type PeriodName = ValueOf<typeof PERIOD>;
