import {
  ASKED_SETTINGS,
  categoryOfType,
  cityNamed,
  DISCOVER_SORT,
  DISCOVER_SORTS,
  type DiscoverSort,
  EVENT_CATEGORIES,
  EVENT_CATEGORY,
  EVENT_TYPES,
  type EventCategory,
  isListOfOutings,
  LANGUAGES,
  MAX_SEARCH,
  OUTING_LEVELS,
  startOfIndiaDay,
  TYPE_NAMES,
  weekendOf,
} from '@kataar/shared';
import { CATEGORIES } from '@/common/constants/categories';
import { LEVEL_WORDS, SETTING_NAMES } from '@/common/constants/visit';
import {
  addDays,
  type DayRange,
  rangeInWords,
  readRange,
  todayIn,
  weekday,
} from '@/common/helpers/calendar';
import { languageName } from '@/common/helpers/languages';
import {
  type Filters,
  NAMED_DAY,
  NAMED_DAYS,
  type NamedDays,
  type Price,
  PRICE,
  PRICES,
} from '@/modules/explore/types';

const PAGE_SIZE = 24;
/** Of one day, before a button leads to all of them. */
export const EVENTS_OF_DAY = 6;

export const NO_FILTERS: Filters = {
  q: '',
  category: null,
  type: null,
  city: null,
  when: null,
  price: null,
  language: null,
  setting: null,
  forChildren: false,
  level: null,
  picked: false,
  sort: DISCOVER_SORT.SOONEST,
};

/** The category that this list is about, also when it is about one type of it. */
export const categoryOfPage = ({
  category,
  type,
}: Pick<Filters, 'category' | 'type'>): EventCategory | null =>
  category ?? (type && categoryOfType(type));

export type Asked = Record<string, string | string[] | undefined>;

/** Reads what stands behind the `?`. What it does not know is left out, so an old or mistyped link still opens. */
export const parseFilters = (address: Asked): Filters => {
  const read = (name: string) => {
    const value = address[name];
    return typeof value === 'string' ? value.trim().slice(0, MAX_SEARCH).trim() : '';
  };
  const type = known(EVENT_TYPES, read('type'));
  return {
    q: read('q'),
    category: type ? null : known(EVENT_CATEGORIES, read('category')),
    type,
    city: read('city') || null,
    when: known(NAMED_DAYS, read('when')) ?? readRange(read('from'), read('to')),
    price: known(PRICES, read('price')),
    language: known(LANGUAGES, read('language')),
    setting: known(ASKED_SETTINGS, read('setting')),
    forChildren: read('children') === YES,
    level: known(OUTING_LEVELS, read('level')),
    picked: read('picked') === YES,
    sort: known(DISCOVER_SORTS, read('sort')) ?? DISCOVER_SORT.SOONEST,
  };
};

const YES = 'yes';
const known = <T extends string>(list: readonly T[], value: string): T | null =>
  list.find((item) => item === value) ?? null;

/** The other way round. Defaults are left out. */
export const writeFilters = ({
  q,
  category,
  type,
  city,
  when,
  price,
  language,
  setting,
  forChildren,
  level,
  picked,
  sort,
}: Filters): URLSearchParams => {
  const address = new URLSearchParams();
  if (q) {
    address.set('q', q);
  }
  if (category) {
    address.set('category', category);
  }
  if (type) {
    address.set('type', type);
  }
  if (city) {
    address.set('city', city);
  }
  if (typeof when === 'string') {
    address.set('when', when);
  } else if (when) {
    address.set('from', when.from);
    address.set('to', when.to);
  }
  if (price) {
    address.set('price', price);
  }
  if (language) {
    address.set('language', language);
  }
  if (setting) {
    address.set('setting', setting);
  }
  if (forChildren) {
    address.set('children', YES);
  }
  if (level) {
    address.set('level', level);
  }
  if (picked) {
    address.set('picked', YES);
  }
  if (sort !== DISCOVER_SORT.SOONEST) {
    address.set('sort', sort);
  }
  return address;
};

/** The same question for `GET /v1/discover`, without the cursor. */
export const discoverQuery = (
  {
    q,
    category,
    type,
    city,
    when,
    price,
    language,
    setting,
    forChildren,
    level,
    picked,
    sort,
  }: Filters,
  now: number,
): string => {
  const query = new URLSearchParams({ limit: String(PAGE_SIZE), sort });
  if (q) {
    query.set('q', q);
  }
  if (category) {
    query.set('category', category);
  }
  if (type) {
    query.set('type', type);
  }
  if (city) {
    query.set('city', city);
  }
  const days = daysAsked(when, now);
  if (days) {
    query.set('from', startOfIndiaDay(days.from).toISOString());
    query.set('to', startOfIndiaDay(days.to, 1).toISOString());
  }
  // A list of one day is where the rest of that day stands
  const isOneDay = days !== null && days.from === days.to;
  // Outings stand by weekend and festivals by month, which have all of them
  const isByDay = !isListOfOutings({ category, type }) && category !== EVENT_CATEGORY.FESTIVAL;
  if (sort === DISCOVER_SORT.SOONEST && isByDay && !isOneDay) {
    query.set('perDay', String(EVENTS_OF_DAY));
  }
  if (price) {
    query.set('maxPriceMinor', String(mostMinor(price)));
  }
  if (language) {
    query.set('language', language);
  }
  if (setting) {
    query.set('setting', setting);
  }
  if (forChildren) {
    query.set('forChildren', 'true');
  }
  if (level) {
    query.set('level', level);
  }
  if (picked) {
    query.set('picked', 'true');
  }
  return query.toString();
};

/** The most a ticket may cost then. */
export const mostMinor = (price: Price): number => (price === PRICE.FREE ? 0 : Number(price) * 100);

const daysAsked = (when: Filters['when'], now: number): DayRange | null =>
  typeof when === 'string' ? daysOf(when, now) : when;

/** Today, or the first day asked for when that is still to come. */
export const firstDay = ({ when }: Filters, now: number): string => {
  const [today, days] = [todayIn('Asia/Kolkata', now), daysAsked(when, now)];
  return days && days.from > today ? days.from : today;
};

const SUNDAY = 6;
export const daysOf = (when: NamedDays, now: number): DayRange => {
  const today = todayIn('Asia/Kolkata', now);
  switch (when) {
    case NAMED_DAY.TODAY:
      return { from: today, to: today };
    case NAMED_DAY.TOMORROW:
      return { from: addDays(today, 1), to: addDays(today, 1) };
    case NAMED_DAY.WEEKEND: {
      const days = weekendOf(today);
      return { from: days[0]!, to: days.at(-1)! };
    }
    case NAMED_DAY.NEXT_WEEKEND: {
      const saturday = addDays(today, SUNDAY - weekday(today) + 6);
      return { from: saturday, to: addDays(saturday, 1) };
    }
    case NAMED_DAY.WEEK:
      return { from: today, to: addDays(today, 6) };
  }
};

/** A city we can name in a title. An address can say anything, so it has to be one we know, or one with something on sale. */
export const knownCity = (city: string | null, withEvents: { name: string }[]): string | null => {
  if (!city) {
    return null;
  }
  return (
    cityNamed(city)?.name ??
    withEvents.find(({ name }) => name.toLowerCase() === city.toLowerCase())?.name ??
    null
  );
};

export const WHEN_NAMES: Readonly<Record<NamedDays, string>> = {
  [NAMED_DAY.TODAY]: 'Today',
  [NAMED_DAY.TOMORROW]: 'Tomorrow',
  [NAMED_DAY.WEEKEND]: 'This weekend',
  [NAMED_DAY.NEXT_WEEKEND]: 'Next weekend',
  [NAMED_DAY.WEEK]: 'Next 7 days',
};
export const PRICE_NAMES: Readonly<Record<Price, string>> = {
  [PRICE.FREE]: 'Free',
  [PRICE.UP_TO_500]: 'Up to ₹500',
  [PRICE.UP_TO_1000]: 'Up to ₹1,000',
  [PRICE.UP_TO_2500]: 'Up to ₹2,500',
};

export const SORT_NAMES: Readonly<Record<DiscoverSort, string>> = {
  [DISCOVER_SORT.SOONEST]: 'Soonest first',
  [DISCOVER_SORT.PRICE]: 'Lowest price first',
  [DISCOVER_SORT.NEW]: 'Newly added',
};

export interface SetFilter {
  key: keyof Filters;
  name: string;
  /** The filters with this one taken off. */
  without: Filters;
}

/** What narrows the list, in the order of the page. The sort does not: it hides nothing. */
export const setFilters = (filters: Filters): SetFilter[] => {
  const { q, category, type, city, when, level } = filters;
  return named(filters, [
    ['q', q ? `"${q}"` : null],
    ['category', category && CATEGORIES[category].many],
    ['type', type && TYPE_NAMES[type].many],
    ['city', city],
    ['when', whenName(when)],
    ['level', level && LEVEL_WORDS[level].name],
    ...finer(filters),
  ]);
};

type Named = [keyof Filters, string | null];

const finer = ({ price, language, setting, forChildren, picked }: Filters): Named[] => [
  ['price', price && PRICE_NAMES[price]],
  ['language', language && languageName(language)],
  ['setting', setting && SETTING_NAMES[setting]],
  ['forChildren', forChildren ? 'For children' : null],
  ['picked', picked ? 'Picked by Kataar' : null],
];

/** What is set, and seen neither in the title nor in the search nor in the buttons of the page. */
export const extras = (filters: Filters): SetFilter[] => {
  const { sort } = filters;
  return named(filters, [
    ...finer(filters),
    ['sort', sort === NO_FILTERS.sort ? null : SORT_NAMES[sort]],
  ]);
};

const named = (filters: Filters, names: Named[]): SetFilter[] =>
  names.flatMap(([key, name]) =>
    name ? [{ key, name, without: { ...filters, [key]: NO_FILTERS[key] } }] : [],
  );

/** The same list with none of these. */
export const cleared = (filters: Filters, set: SetFilter[]): Filters =>
  set.reduce((next, { key }) => ({ ...next, [key]: NO_FILTERS[key] }), filters);

export const whenName = (when: Filters['when']): string | null => {
  if (when === null) {
    return null;
  }
  return typeof when === 'string' ? WHEN_NAMES[when] : rangeInWords(when);
};
