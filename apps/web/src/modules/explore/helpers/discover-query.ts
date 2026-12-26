import { DISCOVER_SORT, EVENT_CATEGORY, isListOfOutings, startOfIndiaDay } from '@kataar/shared';
import { toQueryString } from '@/common/helpers/query-string';
import type { DayRange } from '@/common/types/helpers';
import { EVENTS_PER_DAY } from '@/modules/explore/constants/filters';
import { findDayRange } from '@/modules/explore/helpers/day-range';
import { toMaxPriceMinor } from '@/modules/explore/helpers/filters';
import type { Filters } from '@/modules/explore/types/explore';

const PAGE_SIZE = 24;

export const discoverQuery = (filters: Filters, now: number): string => {
  const { price, forChildren, picked } = filters;
  const days = findDayRange(filters.when, now);
  return toQueryString({
    limit: String(PAGE_SIZE),
    sort: filters.sort,
    q: filters.q,
    category: filters.category,
    type: filters.type,
    city: filters.city,
    from: days && startOfIndiaDay(days.from).toISOString(),
    to: days && startOfIndiaDay(days.to, 1).toISOString(),
    perDay: hasDayLimit(filters, days) && String(EVENTS_PER_DAY),
    maxPriceMinor: price && String(toMaxPriceMinor(price)),
    language: filters.language,
    setting: filters.setting,
    forChildren: forChildren && 'true',
    level: filters.level,
    picked: picked && 'true',
  });
};

const hasDayLimit = (filters: Filters, days: DayRange | null): boolean => {
  const isSoonestFirst = filters.sort === DISCOVER_SORT.SOONEST;
  // A list of one day is where the rest of that day stands
  const isOneDay = days !== null && days.from === days.to;
  // Outings stand by weekend and festivals by month, which have all of them
  const isByDay = !isListOfOutings(filters) && filters.category !== EVENT_CATEGORY.FESTIVAL;
  return isSoonestFirst && isByDay && !isOneDay;
};
