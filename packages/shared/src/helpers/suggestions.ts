import type { EventType } from '../constants/event-types.ts';
import type { EventCategory } from '../constants/event.ts';
import type { OnSaleGroup, Suggestions } from '../contracts/discover.ts';
import { citiesStarting, cityNamed } from './cities.ts';
import { alsoShownIn } from './event-types.ts';
import { findKinds, significantWords } from './search-terms.ts';
import { wordsOf } from './type-search.ts';
import { isListOfOutings } from './visit.ts';
import type { Kind, KindSuggestions, NamedSuggestions, TypedWords } from '../types/explore.ts';

export const MOST_OF_EACH = 3;

/** More than this nobody reads while typing, and a phone has no room for it. */
const MAX_SUGGESTIONS = 9;

export const citySpellings = (city: string): string[] =>
  cityNamed(city)?.names.map((name) => name.toLowerCase()) ?? [city.toLowerCase()];

/** Somebody who has only begun with the last word is still looking for the ones before it. */
export const findMeantKinds = (words: string[]): Kind[] => {
  const kinds = findKinds(words);
  return kinds.length > 0 ? kinds : findKinds(words.slice(0, -1));
};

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
    events: groups
      .filter((group) => isOfKind(group, kind))
      .reduce((sum, group) => sum + listedEvents(kind, group), 0),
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

export const findCities = (words: string[], groups: OnSaleGroup[]): Suggestions['cities'] => {
  const typed = words.join(' ');
  if (!typed) {
    return [];
  }
  // An organizer can make up thousands of cities, and all other requests wait while this runs.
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
      events: citySpellings(name).reduce(
        (sum, spelling) => sum + (eventsBySpelling.get(spelling) ?? 0),
        0,
      ),
    }))
    .toSorted((a, b) => b.events - a.events)
    .slice(0, MOST_OF_EACH);
};

/** Some write it with a capital letter and some without. */
const findUnknownCities = (typed: string, groups: OnSaleGroup[]): string[] => {
  const names = new Map<string, string>();
  for (const { city } of groups) {
    if (city && !cityNamed(city) && wordsOf(city).join(' ').startsWith(typed)) {
      names.set(city.toLowerCase(), city);
    }
  }
  return [...names.values()];
};

/** A city that is typed counts before `chosenCity`. */
export const readTypedWords = (q: string, chosenCity: string | undefined): TypedWords => {
  const words = significantWords(q);
  const typedCity = words.find((word) => cityNamed(word));
  return {
    words,
    typedCity,
    otherWords: words.filter((word) => word !== typedCity),
    city: typedCity ?? chosenCity,
  };
};

export const selectGroupsIn = (groups: OnSaleGroup[], city: string): OnSaleGroup[] => {
  const spellings = citySpellings(city);
  return groups.filter((group) => group.city && spellings.includes(group.city.toLowerCase()));
};

/** What the shared list of groups knows without asking for a name. */
export const suggestKinds = (
  { words, otherWords, city }: TypedWords,
  groups: OnSaleGroup[],
): KindSuggestions => {
  const inCity = city === undefined ? groups : selectGroupsIn(groups, city);
  return {
    city: city === undefined ? null : (cityNamed(city)?.name ?? null),
    kinds: countKinds(inCity, words.length > 0 ? findMeantKinds(otherWords) : rankKinds(inCity)),
    cities: findCities(words, groups),
  };
};

/** Events before people, and people before stores, as far as there is room. */
export const fitSuggestions = <Event>(
  found: KindSuggestions,
  { events, performers, stores }: NamedSuggestions<Event>,
) => {
  const room = MAX_SUGGESTIONS - found.kinds.length - found.cities.length - events.length;
  const chosen = performers.slice(0, room);
  return { ...found, events, performers: chosen, stores: stores.slice(0, room - chosen.length) };
};
