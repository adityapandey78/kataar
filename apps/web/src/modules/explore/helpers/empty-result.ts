import {
  categoryOfType,
  EVENT_CATEGORY,
  type EventCategory,
  type EventType,
  isListOfOutings,
  TYPE_NAMES,
} from '@kataar/shared';
import { CATEGORIES } from '@/common/constants/categories';
import { INDIA_TIME_ZONE } from '@/common/constants/time';
import { todayIn, weekdayName } from '@/common/helpers/calendar';
import { plural } from '@/common/helpers/format';
import { CATEGORY_TEXTS } from '@/modules/explore/constants/category-texts';
import { NAMED_DAY } from '@/modules/explore/constants/filters';
import { toDayRange } from '@/modules/explore/helpers/day-range';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import type { Counts, Filters } from '@/modules/explore/types/explore';
import type { EmptyList, EmptyResult, NextStep } from '@/modules/explore/types/helpers';

export const explainEmptyResult = (
  filters: Filters,
  city: string | null,
  { cities }: Pick<Counts, 'cities'>,
  now: number,
): EmptyResult => {
  const { category, type, when } = filters;
  if (filters.city && !city) {
    return explainUnknownCity(filters);
  }
  const list: EmptyList = {
    filters,
    city,
    inCityText: city ? ` ${isListOfOutings(filters) ? 'near' : 'in'} ${city}` : '',
    otherCitiesEventCount: cities
      .filter(({ name }) => name !== city)
      .reduce((sum, { events }) => sum + events, 0),
    now,
  };
  if (filters.q) {
    return explainEmptySearch(list);
  }
  if (hasFineFilters(filters)) {
    return explainTooManyFilters(list);
  }
  if (category === EVENT_CATEGORY.FESTIVAL && (city || when)) {
    return explainNoFestival();
  }
  if (when && isListOfOutings(filters)) {
    return explainNoOuting(list, when);
  }
  if (when && (category || type)) {
    return explainTooManyFilters(list);
  }
  if (type) {
    return explainEmptyType(list, type);
  }
  if (category) {
    return explainEmptyCategory(list, category);
  }
  if (when) {
    return explainQuietDays(list, when);
  }
  return city ? explainEmptyCity(list, city) : NOTHING_ON_SALE;
};

const NOTHING_ON_SALE: EmptyResult = {
  title: 'Nothing on sale right now',
  text: 'An empty stage. New events show up here as organizers add them.',
  nextSteps: [],
};

const hasFineFilters = ({ price, language, setting, forChildren, level, picked }: Filters) =>
  Boolean(price || language || setting || forChildren || level || picked);

const explainUnknownCity = (filters: Filters): EmptyResult => ({
  title: 'We do not know this city yet',
  text: `"${filters.city}" may be spelled another way, or no event there is on Kataar.`,
  nextSteps: [seeEveryCity(filters)],
});

const explainEmptySearch = (list: EmptyList): EmptyResult => {
  const { filters, city, inCityText, otherCitiesEventCount } = list;
  const { q, category, type, when } = filters;
  if (city && otherCitiesEventCount > 0) {
    return {
      title: `Nothing for "${q}"${inCityText}`,
      text: `But ${plural(otherCitiesEventCount, 'event')} in other cities.`,
      nextSteps: [seeEveryCity(filters, 'Look in every city')],
    };
  }
  if (category || type || when || hasFineFilters(filters)) {
    return { ...explainTooManyFilters(list), title: `Nothing for "${q}" with these filters` };
  }
  return {
    title: `Nothing for "${q}"`,
    text: 'Check the spelling, or try one word less. An artist, an event, a venue or a city works too.',
    nextSteps: [seeEverything(list)],
  };
};

const explainTooManyFilters = (list: EmptyList): EmptyResult => ({
  title: 'Nothing with these filters',
  text: 'Tap one to take it away.',
  nextSteps: [seeEverything(list)],
  canRemoveFilters: true,
});

const explainNoFestival = (): EmptyResult => ({
  title: 'No festival here yet',
  text: 'New ones show here as soon as organizers put them on sale.',
  nextSteps: [
    {
      label: 'See all festivals',
      filters: { ...NO_FILTERS, category: EVENT_CATEGORY.FESTIVAL },
    },
  ],
});

const explainNoOuting = (
  { filters, inCityText, now }: EmptyList,
  when: NonNullable<Filters['when']>,
): EmptyResult => ({
  title: `${nameQuietDays(when, now)}${inCityText}`,
  text: 'Nothing is on sale for these days.',
  nextSteps: [{ label: 'See the next ones', filters: { ...filters, when: null } }],
});

const explainEmptyType = (list: EmptyList, type: EventType): EmptyResult => {
  const { filters, inCityText } = list;
  const typeName = TYPE_NAMES[type].many;
  const category = categoryOfType(type);
  return {
    title: `Nothing under ${typeName}${inCityText} right now`,
    text: 'The next ones show here as soon as they go on sale.',
    nextSteps: [
      {
        label: `See all ${CATEGORIES[category].many}`,
        filters: { ...filters, type: null, category },
      },
      ...seeInOtherCities(list, `${typeName} in every city`),
    ],
  };
};

const explainEmptyCategory = (list: EmptyList, category: EventCategory): EmptyResult => {
  const categoryName = CATEGORIES[category].many;
  return {
    title: `Nothing under ${categoryName}${list.inCityText} right now`,
    text: CATEGORY_TEXTS[category].none,
    nextSteps: [seeEverything(list), ...seeInOtherCities(list, `${categoryName} in every city`)],
  };
};

const explainQuietDays = (list: EmptyList, when: NonNullable<Filters['when']>): EmptyResult => ({
  title: `${nameQuietDays(when, list.now)}${list.inCityText}`,
  text: 'Nothing is on sale for these days.',
  nextSteps: [
    { label: 'See any day', filters: { ...list.filters, when: null } },
    ...seeInOtherCities(list),
  ],
});

const explainEmptyCity = ({ filters }: EmptyList, city: string): EmptyResult => ({
  title: `Nothing on in ${city} right now`,
  text: `No event in ${city} is on sale on Kataar.`,
  nextSteps: [seeEveryCity(filters)],
});

const seeEverything = ({ filters, city }: EmptyList): NextStep => ({
  label: city ? `See everything in ${city}` : 'See everything',
  filters: { ...NO_FILTERS, city: filters.city, sort: filters.sort },
});

const seeEveryCity = (filters: Filters, label = 'See every city'): NextStep => ({
  label,
  filters: { ...filters, city: null },
});

const seeInOtherCities = (
  { filters, otherCitiesEventCount }: EmptyList,
  label?: string,
): NextStep[] => (otherCitiesEventCount > 0 ? [seeEveryCity(filters, label)] : []);

const nameQuietDays = (when: NonNullable<Filters['when']>, now: number): string => {
  switch (when) {
    case NAMED_DAY.TODAY:
      return `A quiet ${weekdayName(todayIn(INDIA_TIME_ZONE, now))}`;
    case NAMED_DAY.TOMORROW:
      return `A quiet ${weekdayName(toDayRange(NAMED_DAY.TOMORROW, now).from)}`;
    case NAMED_DAY.WEEKEND:
      return 'Nothing this weekend';
    case NAMED_DAY.NEXT_WEEKEND:
      return 'Nothing next weekend';
    default:
      return 'Nothing on these days';
  }
};
