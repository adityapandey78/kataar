import {
  alsoShownIn,
  categoryOfType,
  citiesNamed,
  citiesStarting,
  distance,
  EVENT_CATEGORIES,
  EVENT_CATEGORY,
  EVENT_TYPES,
  type EventCategory,
  type EventType,
  phrasesOf,
  TYPE_NAMES,
  TYPE_WORDS,
  wordAt,
  wordsOf,
} from '@kataar/shared';

/** One thing that an event must have to be found: the text itself in one of its names, or what the text means. */
export interface SearchTerm {
  /** Only letters and digits, and a space within the name of a city or state. */
  text: string;
  /** What the event's city can be called, in small letters. */
  places: string[];
  types: EventType[];
  categories: EventCategory[];
}

/** For somebody who pastes a page. Nobody types so many. */
const MOST_TERMS = 8;
/** Below this almost any city begins with it. */
const FEWEST_LETTERS = 3;
/** "Dadra, Daman and Diu" */
const LONGEST_PLACE = 4;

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

const joined = (words: string[]): string => {
  return words.map(singular).join('');
};

const SPLIT_NAMES = /, | and | or /;
/** What each type is called, as one word: "stand-up" is standup, and "EDM and techno" is edm, and techno. */
const TYPES_CALLED = Map.groupBy(
  EVENT_TYPES.flatMap((type) => {
    const { many, one } = TYPE_NAMES[type];
    const names = [
      ...many.split(SPLIT_NAMES),
      ...one.split(SPLIT_NAMES),
      ...TYPE_WORDS[type].words.split(', '),
    ];
    return [...new Set(names.map((name) => joined(wordsOf(name))))].map((name) => ({ name, type }));
  }),
  ({ name }) => name,
);
const PHRASES = EVENT_TYPES.map((type) => ({ type, phrases: phrasesOf(type) }));
/** "Meet new people" */
const LONGEST_NAME = 4;

export const searchTerms = (q: string): SearchTerm[] => tellingWords(q).map(meaningOf);

/** What was typed, without the words that say nothing. The name of a city stays whole. */
export const tellingWords = (q: string): string[] => {
  const texts = withPlacesWhole(
    q
      .toLowerCase()
      .replaceAll(/['’]/g, '')
      .split(/[^\p{L}\p{M}\p{N}]+/u)
      .filter(Boolean),
  );
  const telling = texts.filter((text) => !SMALL_WORDS.has(text));
  return (telling.length > 0 ? telling : texts).slice(0, MOST_TERMS);
};

/** "navi", "mumbai" is one place, and not every event with "mumbai" in it. */
const withPlacesWhole = (words: string[]): string[] => {
  const texts: string[] = [];
  for (let at = 0; at < words.length;) {
    let length = Math.min(LONGEST_PLACE, words.length - at);
    while (length > 1 && citiesNamed(words.slice(at, at + length).join(' ')).length === 0) {
      length--;
    }
    texts.push(words.slice(at, at + length).join(' '));
    at += length;
  }
  return texts;
};

const meaningOf = (word: string, at: number, words: string[]): SearchTerm => {
  const named = citiesNamed(word);
  const cities = named.length > 0 || word.length < FEWEST_LETTERS ? named : citiesStarting(word);
  const { types, categories } = kindsOf(word, at, words);
  return {
    text: named.length > 0 ? word : singular(word),
    places: cities.flatMap(({ names }) => names.map((name) => name.toLowerCase())),
    types: [...new Set([...types, ...categories.flatMap(alsoShownIn)])],
    categories,
  };
};

/** By a whole name first, with the words beside it: "garba" is a garba night, and only "garba class" is a class. Then by how names begin, so that "wine" finds a wine tasting. */
const kindsOf = (
  word: string,
  at: number,
  words: string[],
): Pick<SearchTerm, 'types' | 'categories'> => {
  const plain = joined(wordsOf(word));
  const types: EventType[] = [];
  for (let from = Math.max(0, at - LONGEST_NAME + 1); from <= at; from++) {
    for (let to = at + 1; to <= Math.min(words.length, from + LONGEST_NAME); to++) {
      types.push(
        ...(TYPES_CALLED.get(joined(words.slice(from, to).flatMap(wordsOf))) ?? []).map(
          ({ type }) => type,
        ),
      );
    }
  }
  const categories = EVENT_CATEGORIES.filter((category) =>
    CATEGORY_WORDS[category].includes(plain),
  );
  if (types.length > 0 || categories.length > 0) {
    return { types, categories };
  }
  return {
    types: PHRASES.filter(({ phrases }) =>
      phrases.some((phrase) => wordAt(phrase, plain) >= 0),
    ).map(({ type }) => type),
    categories: EVENT_CATEGORIES.filter((category) =>
      CATEGORY_WORDS[category].some((known) => known.startsWith(plain)),
    ),
  };
};

export interface Kind {
  category: EventCategory;
  /** Null: all of the category. */
  type: EventType | null;
}

/** The kinds that somebody may mean who is still typing, the closest first. A whole category stands before its types. */
export const kindsLike = (words: string[]): Kind[] => {
  const typed = joined(words.flatMap(wordsOf));
  if (!typed) {
    return [];
  }
  const all = [
    ...EVENT_CATEGORIES.map((category) => ({
      kind: { category, type: null },
      phrases: CATEGORY_WORDS[category].map((word) => [word]),
    })),
    ...PHRASES.map(({ type, phrases }) => ({
      kind: { category: categoryOfType(type), type },
      phrases,
    })),
  ];
  return all
    .map(({ kind, phrases }) => ({
      kind,
      far: Math.min(...phrases.map((phrase) => distance(phrase, typed))),
    }))
    .filter(({ far }) => far < Infinity)
    .toSorted((a, b) => a.far - b.far)
    .map(({ kind }) => kind);
};
