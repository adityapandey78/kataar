import {
  alsoShownIn,
  citiesStarting,
  cityNamed,
  isListOfOutings,
  type OnSaleGroup,
  type Suggestions,
  wordsOf,
} from '@kataar/shared';
import { kindsLike } from '@/modules/discover/domain/search-terms.js';
import type { Kind } from '@/modules/discover/types/domain.js';

export const MOST_OF_EACH = 3;

/** Everything an event's city can say when it is there, in small letters. */
export const spellingsOf = (city: string): string[] =>
  cityNamed(city)?.names.map((name) => name.toLowerCase()) ?? [city.toLowerCase()];

/** Somebody who has only begun with the last word is still looking for the ones before it. */
export const wanted = (words: string[]): Kind[] => {
  const kinds = kindsLike(words);
  return kinds.length > 0 ? kinds : kindsLike(words.slice(0, -1));
};

/** As many of them as the list of this kind shows. */
const listedIn = (kind: Kind, group: OnSaleGroup): number =>
  isListOfOutings(kind) ? group.outings : group.events;

/** To try, before anything is typed. */
export const fullest = (groups: OnSaleGroup[]): Kind[] => {
  const kinds = new Map<string, Kind & { events: number }>();
  for (const group of groups) {
    const { category, type } = group;
    if (type) {
      kinds.set(type, {
        category,
        type,
        events: (kinds.get(type)?.events ?? 0) + listedIn({ category, type }, group),
      });
    }
  }
  return [...kinds.values()]
    .filter(({ events }) => events > 0)
    .toSorted((a, b) => b.events - a.events || a.type!.localeCompare(b.type!));
};

export const kindsIn = (groups: OnSaleGroup[], kinds: Kind[]): Suggestions['kinds'] =>
  kinds.slice(0, MOST_OF_EACH).map(({ category, type }) => {
    const types = alsoShownIn(category);
    const isOne = (group: OnSaleGroup) =>
      type
        ? group.type === type
        : group.category === category || (group.type !== null && types.includes(group.type));
    return {
      category,
      type,
      events: groups
        .filter(isOne)
        .reduce((sum, group) => sum + listedIn({ category, type }, group), 0),
    };
  });

/** Those we know, also when nothing is on there, and those that only their organizers know. */
export const citiesLike = (words: string[], groups: OnSaleGroup[]): Suggestions['cities'] => {
  const typed = words.join(' ');
  if (!typed) {
    return [];
  }
  // Added up once. An organizer can make up thousands of cities, and all other requests wait while this runs
  const events = new Map<string, number>();
  for (const { city, events: more } of groups) {
    if (city) {
      events.set(city.toLowerCase(), (events.get(city.toLowerCase()) ?? 0) + more);
    }
  }
  const known = [...citiesStarting(typed), ...words.map(cityNamed)]
    .filter((city) => city !== null)
    .map(({ name }) => name);
  // Some write it with a capital letter and some without
  const others = new Map(
    groups.flatMap(({ city }) =>
      city && !cityNamed(city) && wordsOf(city).join(' ').startsWith(typed)
        ? [[city.toLowerCase(), city] as const]
        : [],
    ),
  );
  return [...new Set([...known, ...others.values()])]
    .map((name) => ({
      name,
      events: spellingsOf(name).reduce((sum, spelling) => sum + (events.get(spelling) ?? 0), 0),
    }))
    .toSorted((a, b) => b.events - a.events)
    .slice(0, MOST_OF_EACH);
};
