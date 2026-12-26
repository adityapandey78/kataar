import {
  citiesStarting,
  cityNamed,
  EVENT_CATEGORIES,
  EVENT_CATEGORY,
  type EventCategory,
} from '@kataar/shared';
import { Whole } from '@/common/components/icons';
import { CATEGORIES } from '@/common/constants/categories';
import { plural } from '@/common/helpers/format';
import type { Option } from '@/common/types/helpers';
import type { Counts, Filters } from '@/modules/explore/types/explore';

export const ANY = '';

const MAX_CITIES_FOUND = 12;

export const eventCountText = (eventCount = 0): string =>
  eventCount > 0 ? plural(eventCount, 'event') : 'Nothing on right now';

/** Those with events, the one with the most first, and the chosen one. "Other" is where we put what fits nowhere, and nobody looks for that. */
export const categoryChoices = (counts: Counts | null, chosen: EventCategory | null): Option[] => {
  const eventCounts = new Map(counts?.categories.map(({ category, events }) => [category, events]));
  const categories = counts ? [...eventCounts.keys()] : EVENT_CATEGORIES;
  const isChosenMissing = chosen !== null && !categories.includes(chosen);
  const offered = isChosenMissing ? [chosen, ...categories] : categories;
  return [
    { value: ANY, label: 'All events', Icon: Whole },
    ...offered
      .filter((category) => category !== EVENT_CATEGORY.OTHER || chosen === EVENT_CATEGORY.OTHER)
      .map((category) => ({
        value: category,
        label: CATEGORIES[category].many,
        Icon: CATEGORIES[category].Icon,
        note: counts ? eventCountText(eventCounts.get(category)) : undefined,
      })),
  ];
};

/** Always in our order, so that nothing moves under a finger. */
export const sortedCategoryChoices = (
  counts: Counts | null,
  chosen: EventCategory | null,
): Option[] => {
  const [allEvents, ...categories] = categoryChoices(counts, chosen);
  if (categories.length === 0) {
    return [];
  }
  const position = ({ value }: Option) => EVENT_CATEGORIES.indexOf(value as EventCategory);
  return [allEvents!, ...categories.toSorted((a, b) => position(a) - position(b))];
};

/** A type is of another category, so it goes. So does what is asked of outings alone, or never of them. */
export const chooseCategory = (filters: Filters, choice: string): Filters => ({
  ...filters,
  type: null,
  category: (choice || null) as EventCategory | null,
  ...(choice === EVENT_CATEGORY.OUTDOORS ? { language: null } : { level: null }),
});

export const cityChoices = (counts: Counts | null, typed: string): Option[] => {
  const citiesWithEvents = counts?.cities ?? [];
  if (typed.trim()) {
    return searchCities(citiesWithEvents, typed);
  }
  return [
    { value: ANY, label: 'Across India' },
    ...citiesWithEvents.map(({ name, events }) => ({
      value: name,
      label: name,
      note: eventCountText(events),
    })),
  ];
};

/** Every city that is called something like it, also by a suburb or its state: "Mumbai (Thane)". */
const searchCities = (citiesWithEvents: Counts['cities'], typed: string): Option[] => {
  const search = typed.trim().toLowerCase();
  const matches = (name: string) => name.toLowerCase().startsWith(search);
  const eventCounts = new Map(citiesWithEvents.map(({ name, events }) => [name, events]));
  const countEvents = (name: string) => eventCounts.get(name) ?? 0;

  const ourCities = citiesStarting(typed).map(({ name, names }) => ({
    name,
    matchedName: names.find(matches),
  }));
  const otherCities = citiesWithEvents
    .filter(({ name }) => !cityNamed(name) && matches(name))
    .map(({ name }) => ({ name, matchedName: name }));
  return [...ourCities, ...otherCities]
    .toSorted((a, b) => countEvents(b.name) - countEvents(a.name))
    .slice(0, MAX_CITIES_FOUND)
    .map(({ name, matchedName }) => ({
      value: name,
      label: matchedName && matchedName !== name ? `${name} (${matchedName})` : name,
      note: eventCountText(countEvents(name)),
    }));
};
