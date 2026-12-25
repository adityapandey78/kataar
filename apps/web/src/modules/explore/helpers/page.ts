import { categoryOfType, EVENTS_FOR_FILTERS, EVENTS_FOR_TOOLS, type EventCategory, type EventType, type Language, SECOND_CATEGORY, TYPE_NAMES } from '@kataar/shared';
import { extras, mostMinor, NO_FILTERS } from '@/modules/explore/helpers/filters';
import { type Counts, type Filters, type Price, PRICES } from '@/modules/explore/types';

// What a page of Explore shows beside its events. All of it depends on how much there is.

/** Nothing narrows it but a city. Somebody who filters is no longer strolling. */
export const isStrolling = (filters: Filters): boolean => Object.entries(filters).every(([key, value]) => key === 'city' || value === NO_FILTERS[key as keyof Filters]);

/** A city with so few events that all of them are in sight. Then there is nothing to search, and room for other cities. */
export const isSmall = (filters: Filters, counts: Counts | null): boolean => filters.city !== null && isStrolling(filters) && counts !== null && counts.total > 0 && counts.total < EVENTS_FOR_TOOLS;

/** What is set must be there to be taken off. */
export const hasFilters = (filters: Filters, counts: Counts | null): boolean => counts === null || counts.total >= EVENTS_FOR_FILTERS || extras(filters).length > 0;

/** Prices that would leave some of the events and not all. */
export function priceChoices(counts: Counts | null, chosen: Price | null): Price[] {
  const prices = counts?.prices;
  if (!prices) return chosen ? [chosen] : [...PRICES];
  return PRICES.filter((price) => price === chosen || (prices.lowestMinor <= mostMinor(price) && prices.highestMinor > mostMinor(price)));
}

/** The fullest first. Nobody has to choose when everything is in the same language. */
export function languageChoices(counts: Counts | null, chosen: Language | null): Language[] {
  const found = counts?.languages ?? [];
  if (!chosen && found.length === 1 && found[0]!.events === counts?.total) return [];
  const languages = found.map(({ language }) => language);
  return chosen && !languages.includes(chosen) ? [chosen, ...languages] : languages;
}

/** The category that this page is about, also when it is about one type of it. */
export const categoryOfPage = ({ category, type }: Pick<Filters, 'category' | 'type'>): EventCategory | null => category ?? (type && categoryOfType(type));

/** Fewer would make a list too short to be worth a word. */
const ENOUGH_OF_TYPE = 3;

/** The types of a category as words to choose from, the fullest first. None unless two of them are worth it. */
export function typeChoices(filters: Filters, counts: Counts | null): { type: EventType; label: string }[] {
  const category = categoryOfPage(filters);
  const types = (counts?.types ?? []).filter(({ type }) => categoryOfType(type) === category || SECOND_CATEGORY[type] === category);
  if (types.filter(({ events }) => events >= ENOUGH_OF_TYPE).length < 2) return [];
  return types.map(({ type }) => ({ type, label: TYPE_NAMES[type].many }));
}
