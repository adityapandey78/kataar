import {
  ASKED_SETTINGS,
  type AskedSetting,
  categoryOfType,
  EVENT_CATEGORY,
  EVENTS_FOR_FILTERS,
  EVENTS_FOR_TOOLS,
  type EventType,
  isListOfOutings,
  type Language,
  SECOND_CATEGORY,
  TYPE_NAMES,
} from '@kataar/shared';
import { LIST_LAYOUT, type ListLayout } from '@/modules/explore/constants/page';
import { categoryOfPage, extras, mostMinor, NO_FILTERS } from '@/modules/explore/helpers/filters';
import { type Counts, type Filters, type Price, PRICES } from '@/modules/explore/types';

// What a page of Explore shows beside its events. All of it depends on how much there is.

/** Nothing narrows it but a city. Somebody who filters is no longer strolling. */
export const isStrolling = (filters: Filters): boolean =>
  Object.entries(filters).every(
    ([key, value]) => key === 'city' || value === NO_FILTERS[key as keyof Filters],
  );

/** A city with so few events that all of them are in sight. Then there is nothing to search, and room for other cities. */
export const isSmall = (filters: Filters, counts: Counts | null): boolean =>
  filters.city !== null &&
  isStrolling(filters) &&
  counts !== null &&
  counts.total > 0 &&
  counts.total < EVENTS_FOR_TOOLS;

/** How a list is laid out. */
export type View = ListLayout;

/** While nobody knows how many festivals there are, there are enough. */
export const viewOf = (filters: Filters, counts: Counts | null): View => {
  // On a poster in a row nobody reads how hard it is
  if (filters.sort !== NO_FILTERS.sort) {
    return isListOfOutings(filters) ? LIST_LAYOUT.ROWS : LIST_LAYOUT.POSTERS;
  }
  if (isListOfOutings(filters)) {
    return LIST_LAYOUT.WEEKENDS;
  }
  return filters.category === EVENT_CATEGORY.FESTIVAL &&
    (counts === null || counts.months.length > 0)
    ? LIST_LAYOUT.MONTHS
    : LIST_LAYOUT.DAYS;
};

/** What is set must be there to be taken off. Festivals by month are chosen by their month. */
export const hasFilters = (filters: Filters, counts: Counts | null): boolean =>
  extras(filters).length > 0 ||
  (viewOf(filters, counts) !== LIST_LAYOUT.MONTHS &&
    (counts === null || counts.total >= EVENTS_FOR_FILTERS));

/** Prices that would leave some of the events and not all. */
export const priceChoices = (counts: Counts | null, chosen: Price | null): Price[] => {
  const prices = counts?.prices;
  if (!prices) {
    return chosen ? [chosen] : [...PRICES];
  }
  return PRICES.filter(
    (price) =>
      price === chosen ||
      (prices.lowestMinor <= mostMinor(price) && prices.highestMinor > mostMinor(price)),
  );
};

/** The fullest first. Nobody has to choose when everything is in the same language, and nobody chooses a trek by it. */
export const languageChoices = (counts: Counts | null, filters: Filters): Language[] => {
  if (isListOfOutings(filters)) {
    return [];
  }
  const chosen = filters.language;
  const found = counts?.languages ?? [];
  if (!chosen && found.length === 1 && found[0]!.events === counts?.total) {
    return [];
  }
  const languages = found.map(({ language }) => language);
  return chosen && !languages.includes(chosen) ? [chosen, ...languages] : languages;
};

/** Some of the events and not all, or the choice would change nothing. */
const divides = (events: number, counts: Counts | null) =>
  counts !== null && events > 0 && events < counts.total;

export const settingChoices = (
  counts: Counts | null,
  chosen: AskedSetting | null,
): AskedSetting[] => {
  const events = new Map(counts?.settings.map((one) => [one.setting, one.events]));
  if (!chosen && ![...events.values()].some((number) => divides(number, counts))) {
    return [];
  }
  return ASKED_SETTINGS.filter((setting) => setting === chosen || events.has(setting));
};

export const asksForChildren = (counts: Counts | null, isChosen: boolean): boolean =>
  isChosen || divides(counts?.forChildren ?? 0, counts);

/** Fewer would make a list too short to be worth a word. */
const ENOUGH_OF_TYPE = 3;

/** The types of a category as words to choose from, the fullest first. None unless two of them are worth it. */
export const typeChoices = (
  filters: Filters,
  counts: Counts | null,
): { type: EventType; label: string }[] => {
  const category = categoryOfPage(filters);
  const types = (counts?.types ?? []).filter(
    ({ type }) => categoryOfType(type) === category || SECOND_CATEGORY[type] === category,
  );
  if (types.filter(({ events }) => events >= ENOUGH_OF_TYPE).length < 2) {
    return [];
  }
  return types.map(({ type }) => ({ type, label: TYPE_NAMES[type].many }));
};
