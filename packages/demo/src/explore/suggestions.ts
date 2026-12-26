import {
  cityNamed,
  countKinds,
  findCities,
  findMeantKinds,
  isUnderOutdoors,
  type Json,
  MAX_SUGGESTIONS,
  MOST_OF_EACH,
  type OnSaleGroup,
  type OnSaleOverview,
  rankKinds,
  readTypedWords,
  selectGroupsIn,
  singular,
  type Suggestions,
  type TypedWords,
} from '@kataar/shared';
import { shownEvents } from '../recording.ts';
import type { ShownEvent } from '../types/explore.ts';
import type { Answer } from '../types/question.ts';
import { hasWord, isInCity } from './filters.ts';

const groupEvents = (events: ShownEvent[]): OnSaleGroup[] =>
  [
    ...Map.groupBy(events, ({ card }) =>
      [card.venue.city?.toLowerCase(), card.category, card.type].join('|'),
    ).values(),
  ].map((group) => {
    const { venue, category, type } = group[0]!.card;
    return {
      city: venue.city,
      category,
      type,
      events: group.length,
      outings: group.filter(({ details }) => isUnderOutdoors(details)).length,
    };
  });

/** For the sitemap, and for whoever is typing. */
export const overview: Answer = ({ now }): OnSaleOverview => {
  const events = shownEvents(now);
  return {
    groups: groupEvents(events),
    events: events.map(({ id, storeSlug }) => ({ store: storeSlug, id })),
  };
};

const isCalled = (name: string, words: string[]) =>
  words.every((word) => hasWord(name, singular(word)));

/** "Raga pune" is a raga in Pune, or one with Pune in its name, and "Pune" alone is only the latter. */
const isMeant = (
  name: string,
  event: ShownEvent,
  { words, otherWords, typedCity }: TypedWords,
): boolean =>
  isCalled(name, words) ||
  (typedCity !== undefined &&
    otherWords.length > 0 &&
    isCalled(name, otherWords) &&
    isInCity(event, typedCity));

const mostFirst = <T extends { name: string; events: number }>(named: T[]): T[] =>
  named
    .toSorted((a, b) => b.events - a.events || a.name.localeCompare(b.name))
    .slice(0, MOST_OF_EACH);

const findEvents = (events: ShownEvent[], typed: TypedWords): Json<Suggestions>['events'] => {
  const isThere = (event: ShownEvent) => typed.city === undefined || isInCity(event, typed.city);
  return events
    .filter((event) => isMeant(event.card.name, event, typed))
    .toSorted((a, b) => Number(isThere(b)) - Number(isThere(a)))
    .slice(0, MOST_OF_EACH)
    .map(({ card: { id, name, poster, startsAt, venue, store } }) => ({
      id,
      name,
      poster,
      startsAt,
      venue: { city: venue.city, timezone: venue.timezone },
      store: { slug: store.slug },
    }));
};

const findStores = (events: ShownEvent[], { words }: TypedWords): Suggestions['stores'] =>
  mostFirst(
    [...Map.groupBy(events, ({ storeSlug }) => storeSlug)]
      .map(([slug, ofStore]) => ({
        slug,
        name: ofStore[0]!.card.store.name,
        events: ofStore.length,
      }))
      .filter(({ name }) => isCalled(name, words)),
  );

const findPerformers = (events: ShownEvent[], typed: TypedWords): Suggestions['performers'] => {
  const named = events.flatMap((event) =>
    event.details.performers.flatMap(({ name }) => (isMeant(name, event, typed) ? [name] : [])),
  );
  return mostFirst(
    [...Map.groupBy(named, (name) => name.toLowerCase()).values()].map((names) => ({
      name: names[0]!,
      events: names.length,
    })),
  );
};

export const suggestions: Answer = ({ query, now }): Json<Suggestions> => {
  const typed = readTypedWords(query.get('q') ?? '', query.get('city')?.trim() || undefined);
  const { words, otherWords, city } = typed;
  const events = shownEvents(now);
  const groups = groupEvents(events);
  const inCity = city === undefined ? groups : selectGroupsIn(groups, city);
  const kinds = countKinds(
    inCity,
    words.length > 0 ? findMeantKinds(otherWords) : rankKinds(inCity),
  );
  const cities = findCities(words, groups);
  const isTyping = words.length > 0;
  const named = isTyping ? findEvents(events, typed) : [];
  const room = MAX_SUGGESTIONS - kinds.length - cities.length - named.length;
  const performers = isTyping ? findPerformers(events, typed).slice(0, room) : [];
  return {
    city: city === undefined ? null : (cityNamed(city)?.name ?? null),
    kinds,
    cities,
    events: named,
    performers,
    stores: isTyping ? findStores(events, typed).slice(0, room - performers.length) : [],
  };
};
