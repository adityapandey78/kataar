import { DISCOVER_SORT, type DiscoverSort } from '@kataar/shared';
import { NAMED_DAY, type NamedDays, PRICE, type Price } from '@/modules/explore/constants/filters';

export const WHEN_NAMES: Readonly<Record<NamedDays, string>> = {
  [NAMED_DAY.TODAY]: 'Today',
  [NAMED_DAY.TOMORROW]: 'Tomorrow',
  [NAMED_DAY.WEEKEND]: 'This weekend',
  [NAMED_DAY.NEXT_WEEKEND]: 'Next weekend',
  [NAMED_DAY.WEEK]: 'Next 7 days',
};

export const PRICE_NAMES: Readonly<Record<Price, string>> = {
  [PRICE.FREE]: 'Free',
  [PRICE.UP_TO_500]: 'Up to ₹500',
  [PRICE.UP_TO_1000]: 'Up to ₹1,000',
  [PRICE.UP_TO_2500]: 'Up to ₹2,500',
};

export const SORT_NAMES: Readonly<Record<DiscoverSort, string>> = {
  [DISCOVER_SORT.SOONEST]: 'Soonest first',
  [DISCOVER_SORT.PRICE]: 'Lowest price first',
  [DISCOVER_SORT.NEW]: 'Newly added',
};
