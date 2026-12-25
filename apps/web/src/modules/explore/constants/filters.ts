import { type ValueOf, valuesOf } from '@kataar/shared';

/** Days with a name of their own, as the address says them. */
export const NAMED_DAY = {
  TODAY: 'today',
  TOMORROW: 'tomorrow',
  WEEKEND: 'weekend',
  NEXT_WEEKEND: 'next-weekend',
  WEEK: 'week',
} as const;
export type NamedDays = ValueOf<typeof NAMED_DAY>;
export const NAMED_DAYS = valuesOf(NAMED_DAY);

/** The highest price in rupees, as the address says it. */
export const PRICE = {
  FREE: 'free',
  UP_TO_500: '500',
  UP_TO_1000: '1000',
  UP_TO_2500: '2500',
} as const;
export type Price = ValueOf<typeof PRICE>;
export const PRICES = valuesOf(PRICE);
