import {
  CITIES,
  cityNamed,
  EVENT_CATEGORY,
  type EventCategory,
  type EventType,
  isListOfOutings,
  TYPES_BY_CATEGORY,
} from '@kataar/shared';
import { ROUTE } from '@/common/constants/routes';
import { NAMED_DAY, type NamedDays, PRICE } from '@/modules/explore/constants/filters';
import { parseFilters, writeFilters } from '@/modules/explore/helpers/search-params';
import type { Filters } from '@/modules/explore/types/explore';
import type { AddressParams } from '@/modules/explore/types/helpers';

// `/explore/pune/comedy/this-weekend`: the place, the kind, the days, and whether it is free. Everything finer stands behind the `?`.
// People share these and search engines keep them, so a word that is out is never changed.

/** "Other" is no place to go to. */
const CATEGORY_WORDS: Readonly<
  Record<Exclude<EventCategory, typeof EVENT_CATEGORY.OTHER>, string>
> = {
  music: 'music',
  nightlife: 'nightlife',
  comedy: 'comedy',
  theatre: 'theatre',
  dance: 'dance',
  sports: 'sports',
  outdoors: 'outdoors',
  festival: 'festivals',
  workshop: 'workshops',
  food: 'food',
  talk: 'talks',
  exhibition: 'exhibitions',
};
const DAY_WORDS: Readonly<Record<NamedDays, string>> = {
  [NAMED_DAY.TODAY]: 'today',
  [NAMED_DAY.TOMORROW]: 'tomorrow',
  [NAMED_DAY.WEEKEND]: 'this-weekend',
  [NAMED_DAY.NEXT_WEEKEND]: 'next-weekend',
  [NAMED_DAY.WEEK]: 'next-7-days',
};
const FREE_WORD = PRICE.FREE;
/** Festivals are looked for by name, year after year. The others stay behind the `?` until somebody looks for them there. */
const TYPES_IN_PATH: readonly EventType[] = TYPES_BY_CATEGORY.festival;

const toCityWord = (name: string) => name.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-');
const entriesOf = <T extends string>(words: Readonly<Record<T, string>>) =>
  Object.entries(words) as [T, string][];

/** Exported for the test that no word means two things. */
export const ADDRESS_WORDS: readonly (readonly [string, Partial<Filters>])[] = [
  ...CITIES.flatMap(({ name, names }) =>
    [...new Set(names.map(toCityWord))].map((word) => [word, { city: name }] as const),
  ),
  ...entriesOf(CATEGORY_WORDS).map(([category, word]) => [word, { category }] as const),
  ...TYPES_IN_PATH.map((type) => [type, { type }] as const),
  ...entriesOf(DAY_WORDS).map(([when, word]) => [word, { when }] as const),
  [FREE_WORD, { price: PRICE.FREE }],
];
const FILTERS_BY_WORD = new Map(ADDRESS_WORDS);

/** What an address asks Explore for. Null: it is another page, one of its words means nothing, or two of them say the same thing twice. */
export const readAddress = (pathname: string, params: AddressParams): Filters | null => {
  const [, root, ...words] = pathname.split('/');
  if (`/${root}` !== ROUTE.EXPLORE) {
    return null;
  }
  const pathFilters: Partial<Filters> = {};
  for (const word of words.filter(Boolean)) {
    const wordFilters = FILTERS_BY_WORD.get(word.toLowerCase());
    if (!wordFilters || Object.keys(wordFilters).some((key) => key in pathFilters)) {
      return null;
    }
    Object.assign(pathFilters, wordFilters);
  }
  const filters = { ...parseFilters(params), ...pathFilters };
  return filters.type ? { ...filters, category: null } : filters;
};

/** Every other way to write a list leads here. */
export const exploreHref = (filters: Filters): string => {
  const { category, type, city, when, price } = filters;
  const ourCity = city && cityNamed(city);
  const isOther = category === EVENT_CATEGORY.OTHER;
  const isTypeInPath = type !== null && TYPES_IN_PATH.includes(type);
  const isNamedDay = typeof when === 'string';
  const isFree = price === PRICE.FREE;
  const words = [
    ourCity && toCityWord(ourCity.name),
    category && !isOther && CATEGORY_WORDS[category],
    isTypeInPath && type,
    isNamedDay && DAY_WORDS[when],
    isFree && FREE_WORD,
  ].filter((word) => typeof word === 'string');
  const query = writeFilters({
    ...filters,
    city: ourCity ? null : city,
    category: isOther ? category : null,
    type: isTypeInPath ? null : type,
    when: isNamedDay ? null : when,
    price: isFree ? null : price,
    // Nothing else has one, so it would find nothing
    level: isListOfOutings(filters) ? filters.level : null,
  });
  return [ROUTE.EXPLORE, ...words].join('/') + (query && `?${query}`);
};
