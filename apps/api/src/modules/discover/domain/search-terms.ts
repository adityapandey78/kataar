import { uniq } from 'es-toolkit';
import {
  alsoShownIn,
  categoryOfType,
  citiesNamed,
  citiesStarting,
  matchRank,
  EVENT_CATEGORIES,
  EVENT_CATEGORY,
  EVENT_TYPES,
  type EventCategory,
  type EventType,
  phrasesOf,
  TYPE_NAMES,
  TYPE_WORDS,
  indexOfMatchingWord,
  wordsOf,
} from '@kataar/shared';
import type { Kind, SearchTerm } from '@/modules/discover/types/domain.js';

/** For somebody who pastes a page. Nobody types so many. */
const MAX_TERMS = 8;
/** Below this almost any city begins with it. */
const FEWEST_LETTERS = 3;
/** "Dadra, Daman and Diu" */
const LONGEST_CITY_NAME = 4;

/** They say nothing about an event, unless they are all there is. */
const SMALL_WORDS = new Set([
  'a',
  'an',
  'and',
  'at',
  'event',
  'events',
  'for',
  'in',
  'me',
  'my',
  'near',
  'of',
  'on',
  'show',
  'shows',
  'the',
  'ticket',
  'tickets',
  'to',
]);

/** What people call a category, without the plural. */
const CATEGORY_WORDS: Readonly<Record<EventCategory, string[]>> = {
  [EVENT_CATEGORY.MUSIC]: ['music', 'concert', 'live', 'gig'],
  [EVENT_CATEGORY.NIGHTLIFE]: ['nightlife', 'party', 'partie', 'clubbing'],
  [EVENT_CATEGORY.COMEDY]: ['comedy', 'comedian', 'funny'],
  [EVENT_CATEGORY.THEATRE]: ['theatre', 'theater', 'drama', 'natak'],
  [EVENT_CATEGORY.DANCE]: ['dance', 'dancing', 'nritya'],
  [EVENT_CATEGORY.SPORTS]: ['sport', 'game'],
  [EVENT_CATEGORY.OUTDOORS]: ['outdoor', 'adventure', 'nature', 'outing'],
  [EVENT_CATEGORY.FESTIVAL]: ['festival', 'fest', 'utsav', 'mela'],
  [EVENT_CATEGORY.WORKSHOP]: ['workshop', 'class', 'course'],
  [EVENT_CATEGORY.FOOD]: ['food', 'dinner', 'lunch', 'brunch'],
  [EVENT_CATEGORY.TALK]: ['talk', 'speech'],
  [EVENT_CATEGORY.EXHIBITION]: ['exhibition', 'expo', 'gallery', 'museum'],
  [EVENT_CATEGORY.OTHER]: [],
};

/** Names are compared by how their words begin, so "trek" finds "Treks" as well, but "treks" would not find "Trek". */
export const singular = (word: string): string => {
  if (/^[a-z]+(?:ss|sh|ch|x)es$/.test(word)) {
    return word.slice(0, -2);
  }
  return /^[a-z]{2,}[^s]s$/.test(word) ? word.slice(0, -1) : word;
};

const joinSingular = (words: string[]): string => words.map(singular).join('');

const SPLIT_NAMES = /, | and | or /;
/** What each type is called, as one word: "stand-up" is standup, and "EDM and techno" is edm, and techno. */
const namesOfType = (type: EventType): string[] => {
  const { many, one } = TYPE_NAMES[type];
  const names = [
    ...many.split(SPLIT_NAMES),
    ...one.split(SPLIT_NAMES),
    ...TYPE_WORDS[type].words.split(', '),
  ];
  return uniq(names.map((name) => joinSingular(wordsOf(name))));
};
const TYPES_BY_NAME = Map.groupBy(
  EVENT_TYPES.flatMap((type) => namesOfType(type).map((name) => ({ name, type }))),
  ({ name }) => name,
);
const PHRASES_OF_TYPES = EVENT_TYPES.map((type) => ({ type, phrases: phrasesOf(type) }));
/** "Meet new people" */
const LONGEST_NAME = 4;

export const searchTerms = (q: string): SearchTerm[] => significantWords(q).map(toSearchTerm);

/** What was typed, without the words that say nothing. The name of a city stays whole. */
export const significantWords = (q: string): string[] => {
  const typed = q
    .toLowerCase()
    .replaceAll(/['’]/g, '')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);
  const words = joinCityNames(typed);
  const telling = words.filter((word) => !SMALL_WORDS.has(word));
  return (telling.length > 0 ? telling : words).slice(0, MAX_TERMS);
};

/** "navi", "mumbai" is one place, and not every event with "mumbai" in it. */
const joinCityNames = (words: string[]): string[] => {
  const joined: string[] = [];
  for (let at = 0; at < words.length;) {
    let length = Math.min(LONGEST_CITY_NAME, words.length - at);
    while (length > 1 && citiesNamed(words.slice(at, at + length).join(' ')).length === 0) {
      length--;
    }
    joined.push(words.slice(at, at + length).join(' '));
    at += length;
  }
  return joined;
};

const toSearchTerm = (word: string, at: number, words: string[]): SearchTerm => {
  const named = citiesNamed(word);
  const isCity = named.length > 0;
  const mayBeginCity = !isCity && word.length >= FEWEST_LETTERS;
  const cities = mayBeginCity ? citiesStarting(word) : named;
  const { types, categories } = findKindsOfWord(word, at, words);
  return {
    text: isCity ? word : singular(word),
    places: cities.flatMap(({ names }) => names.map((name) => name.toLowerCase())),
    types: uniq([...types, ...categories.flatMap(alsoShownIn)]),
    categories,
  };
};

/** By a whole name first, with the words beside it: "garba" is a garba night, and only "garba class" is a class. Then by how names begin, so that "wine" finds a wine tasting. */
const findKindsOfWord = (
  word: string,
  at: number,
  words: string[],
): Pick<SearchTerm, 'types' | 'categories'> => {
  const plain = joinSingular(wordsOf(word));
  const types = findTypesNamedAround(at, words);
  const categories = EVENT_CATEGORIES.filter((category) =>
    CATEGORY_WORDS[category].includes(plain),
  );
  if (types.length > 0 || categories.length > 0) {
    return { types, categories };
  }
  return {
    types: PHRASES_OF_TYPES.filter(({ phrases }) =>
      phrases.some((phrase) => indexOfMatchingWord(phrase, plain) >= 0),
    ).map(({ type }) => type),
    categories: EVENT_CATEGORIES.filter((category) =>
      CATEGORY_WORDS[category].some((known) => known.startsWith(plain)),
    ),
  };
};

/** The types whose whole name is this word, or some words in a row with this one among them. */
const findTypesNamedAround = (at: number, words: string[]): EventType[] => {
  const types: EventType[] = [];
  for (let from = Math.max(0, at - LONGEST_NAME + 1); from <= at; from++) {
    const furthest = Math.min(words.length, from + LONGEST_NAME);
    for (let to = at + 1; to <= furthest; to++) {
      const name = joinSingular(words.slice(from, to).flatMap(wordsOf));
      types.push(...(TYPES_BY_NAME.get(name) ?? []).map(({ type }) => type));
    }
  }
  return types;
};

/** The kinds that somebody may mean who is still typing, the closest first. A whole category stands before its types. */
export const findKinds = (words: string[]): Kind[] => {
  const typed = joinSingular(words.flatMap(wordsOf));
  if (!typed) {
    return [];
  }
  const all = [
    ...EVENT_CATEGORIES.map((category) => ({
      kind: { category, type: null },
      phrases: CATEGORY_WORDS[category].map((word) => [word]),
    })),
    ...PHRASES_OF_TYPES.map(({ type, phrases }) => ({
      kind: { category: categoryOfType(type), type },
      phrases,
    })),
  ];
  return all
    .map(({ kind, phrases }) => ({
      kind,
      distance: Math.min(...phrases.map((phrase) => matchRank(phrase, typed))),
    }))
    .filter(({ distance }) => distance < Infinity)
    .toSorted((a, b) => a.distance - b.distance)
    .map(({ kind }) => kind);
};
