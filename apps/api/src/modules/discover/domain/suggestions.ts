import { sumBy } from 'es-toolkit';
import {
  alsoShownIn,
  citiesStarting,
  cityNamed,
  type EventCategory,
  type EventType,
  isListOfOutings,
  type OnSaleGroup,
  type Suggestions,
  wordsOf,
} from '@kataar/shared';
import { findKinds } from '@/modules/discover/domain/search-terms.js';
import type { Kind } from '@/modules/discover/types/domain.js';

export const MOST_OF_EACH = 3;

/** Everything an event's city can say when it is there, in small letters. */
export const citySpellings = (city: string): string[] =>
  cityNamed(city)?.names.map((name) => name.toLowerCase()) ?? [city.toLowerCase()];

/** Somebody who has only begun with the last word is still looking for the ones before it. */
export const findMeantKinds = (words: string[]): Kind[] => {
  const kinds = findKinds(words);
  return kinds.length > 0 ? kinds : findKinds(words.slice(0, -1));
};

/** To try, before anything is typed: the types with the most events. */
export const rankKinds = (groups: OnSaleGroup[]): Kind[] => {
  const ofType = new Map<EventType, { category: EventCategory; events: number }>();
  for (const group of groups) {
    const { category, type } = group;
    if (type) {
      const before = ofType.get(type)?.events ?? 0;
      ofType.set(type, { category, events: before + listedEvents({ category, type }, group) });
    }
  }
  return [...ofType]
    .filter(([, { events }]) => events > 0)
    .toSorted(([a, ofA], [b, ofB]) => ofB.events - ofA.events || a.localeCompare(b))
    .map(([type, { category }]) => ({ category, type }));
};

export const countKinds = (groups: OnSaleGroup[], kinds: Kind[]): Suggestions['kinds'] =>
  kinds.slice(0, MOST_OF_EACH).map((kind) => ({
    category: kind.category,
    type: kind.type,
    events: sumBy(
      groups.filter((group) => isOfKind(group, kind)),
      (group) => listedEvents(kind, group),
    ),
  }));

const isOfKind = (group: OnSaleGroup, { category, type }: Kind): boolean => {
  if (type) {
    return group.type === type;
  }
  return (
    group.category === category ||
    (group.type !== null && alsoShownIn(category).includes(group.type))
  );
};

/** As many of the group as the list of this kind shows. */
const listedEvents = (kind: Kind, group: OnSaleGroup): number =>
  isListOfOutings(kind) ? group.outings : group.events;

/** Those we know, also when nothing is on there, and those that only their organizers know. */
export const findCities = (words: string[], groups: OnSaleGroup[]): Suggestions['cities'] => {
  const typed = words.join(' ');
  if (!typed) {
    return [];
  }
  // Added up once. An organizer can make up thousands of cities, and all other requests wait while this runs
  const eventsBySpelling = new Map<string, number>();
  for (const { city, events } of groups) {
    if (city) {
      const spelling = city.toLowerCase();
      eventsBySpelling.set(spelling, (eventsBySpelling.get(spelling) ?? 0) + events);
    }
  }
  const known = [...citiesStarting(typed), ...words.map(cityNamed)]
    .filter((city) => city !== null)
    .map(({ name }) => name);
  return [...new Set([...known, ...findUnknownCities(typed, groups)])]
    .map((name) => ({
      name,
      events: sumBy(citySpellings(name), (spelling) => eventsBySpelling.get(spelling) ?? 0),
    }))
    .toSorted((a, b) => b.events - a.events)
    .slice(0, MOST_OF_EACH);
};

/** Each once: some write it with a capital letter and some without. */
const findUnknownCities = (typed: string, groups: OnSaleGroup[]): string[] => {
  const names = new Map<string, string>();
  for (const { city } of groups) {
    if (city && !cityNamed(city) && wordsOf(city).join(' ').startsWith(typed)) {
      names.set(city.toLowerCase(), city);
    }
  }
  return [...names.values()];
};
