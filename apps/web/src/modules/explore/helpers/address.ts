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
import { NAMED_DAY, type NamedDays } from '@/modules/explore/constants/filters';
import { parseFilters, writeFilters } from '@/modules/explore/helpers/filters';
import { type Filters } from '@/modules/explore/types/explore';
import type { Asked } from '@/modules/explore/types/helpers';

// `${ROUTE.EXPLORE}/pune/comedy/this-weekend`: the place, the kind, the days, and whether it is free. Everything finer stands behind the `?`.
// People share these and search engines keep them, so a word that is out is never changed.

/** A list of them, as the page is. "Other" is no place to go to. */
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
const FREE = 'free';
/** Festivals are looked for by name, year after year. The others stay behind the `?` until somebody looks for them there. */
const TYPES_IN_PATH: readonly EventType[] = TYPES_BY_CATEGORY.festival;

const cityWord = (name: string) => name.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-');
const entries = <T extends string>(words: Readonly<Record<T, string>>) =>
  Object.entries(words) as [T, string][];

/** Exported for the test that no word means two things. */
export const WORDS: readonly (readonly [string, Partial<Filters>])[] = [
  ...CITIES.flatMap(({ name, names }) =>
    [...new Set(names.map(cityWord))].map((word) => [word, { city: name }] as const),
  ),
  ...entries(CATEGORY_WORDS).map(([category, word]) => [word, { category }] as const),
  ...TYPES_IN_PATH.map((type) => [type, { type }] as const),
  ...entries(DAY_WORDS).map(([when, word]) => [word, { when }] as const),
  [FREE, { price: FREE }],
];
const MEANING = new Map(WORDS);

/** What an address asks Explore for. Null: it is another page, one of its words means nothing, or two of them say the same thing twice. */
export const readAddress = (pathname: string, asked: Asked): Filters | null => {
  const [, root, ...words] = pathname.split('/');
  if (`/${root}` !== ROUTE.EXPLORE) {
    return null;
  }
  const said: Partial<Filters> = {};
  for (const word of words.filter(Boolean)) {
    const meaning = MEANING.get(word.toLowerCase());
    if (!meaning || Object.keys(meaning).some((part) => part in said)) {
      return null;
    }
    Object.assign(said, meaning);
  }
  const filters = { ...parseFilters(asked), ...said };
  return filters.type ? { ...filters, category: null } : filters;
};

/** The one address of a list. Every other way to write it leads here. */
export const exploreHref = (filters: Filters): string => {
  const { category, type, city, when, price } = filters;
  const place = city && cityNamed(city);
  const words = [
    place && cityWord(place.name),
    category && category !== EVENT_CATEGORY.OTHER && CATEGORY_WORDS[category],
    type && TYPES_IN_PATH.includes(type) && type,
    typeof when === 'string' && DAY_WORDS[when],
    price === FREE && FREE,
  ].filter((word) => typeof word === 'string');
  const finer = writeFilters({
    ...filters,
    city: place ? null : city,
    category: category === EVENT_CATEGORY.OTHER ? category : null,
    type: type && TYPES_IN_PATH.includes(type) ? null : type,
    when: typeof when === 'string' ? null : when,
    price: price === FREE ? null : price,
    // Nothing else has one, so it would find nothing
    level: isListOfOutings(filters) ? filters.level : null,
  });
  return [ROUTE.EXPLORE, ...words].join('/') + (finer.size > 0 ? `?${finer}` : '');
};
