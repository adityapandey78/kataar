import {
  EVENT_CATEGORY,
  EVENTS_FOR_FILTERS,
  EVENTS_FOR_TOOLS,
  isListOfOutings,
} from '@kataar/shared';
import { LIST_LAYOUT, type ListLayout } from '@/modules/explore/constants/page';
import { listHiddenActiveFilters, NO_FILTERS } from '@/modules/explore/helpers/filters';
import type { Counts, Filters, ShelvesAnswer } from '@/modules/explore/types/explore';

/** Nothing narrows it but a city. Somebody who filters is no longer strolling. */
export const isStrolling = (filters: Filters): boolean =>
  Object.entries(filters).every(
    ([key, value]) => key === 'city' || value === NO_FILTERS[key as keyof Filters],
  );

export const isCityWithFewEvents = (filters: Filters, counts: Counts | null): boolean => {
  if (filters.city === null || counts === null || !isStrolling(filters)) {
    return false;
  }
  return counts.total > 0 && counts.total < EVENTS_FOR_TOOLS;
};

export const chooseLayout = (filters: Filters, counts: Counts | null): ListLayout => {
  const isOutings = isListOfOutings(filters);
  if (filters.sort !== NO_FILTERS.sort) {
    // On a poster in a row nobody reads how hard it is
    return isOutings ? LIST_LAYOUT.ROWS : LIST_LAYOUT.POSTERS;
  }
  if (isOutings) {
    return LIST_LAYOUT.WEEKENDS;
  }
  // While nobody knows how many festivals there are, there are enough
  const hasMonths = counts === null || counts.months.length > 0;
  const isFestivals = filters.category === EVENT_CATEGORY.FESTIVAL;
  return isFestivals && hasMonths ? LIST_LAYOUT.MONTHS : LIST_LAYOUT.DAYS;
};

export const needsFilterMenu = (filters: Filters, counts: Counts | null): boolean => {
  // What is set must be there to be taken off
  if (listHiddenActiveFilters(filters).length > 0) {
    return true;
  }
  // Festivals by month are chosen by their month
  if (chooseLayout(filters, counts) === LIST_LAYOUT.MONTHS) {
    return false;
  }
  return counts === null || counts.total >= EVENTS_FOR_FILTERS;
};

export const hasTopShelves = ({
  elsewhere: _elsewhere,
  weekend,
  inLanguage,
  now: _now,
  ...rows
}: ShelvesAnswer): boolean =>
  weekend !== null || inLanguage !== null || Object.values(rows).some(({ length }) => length > 0);
