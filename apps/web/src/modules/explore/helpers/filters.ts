import { cityNamed, DISCOVER_SORTS, type DiscoverSort, EVENT_CATEGORIES, EVENT_TYPES, MAX_SEARCH, TYPE_NAMES } from '@kataar/shared';
import { CATEGORIES } from '@/common/constants/categories';
import { addDays, type DayRange, rangeInWords, readRange, todayIn, weekday } from '@/common/helpers/calendar';
import { type Filters, NAMED_DAYS, type NamedDays, type Price, PRICES } from '@/modules/explore/types';

const PAGE_SIZE = 24;
/** India has one timezone and no summer time. */
const INDIA = '+05:30';

export const NO_FILTERS: Filters = { q: '', category: null, type: null, city: null, when: null, price: null, sort: 'soonest' };

export type Asked = Record<string, string | string[] | undefined>;

/** Reads what stands behind the `?`. What it does not know is left out, so an old or mistyped link still opens. */
export function parseFilters(address: Asked): Filters {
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
    sort: known(DISCOVER_SORTS, read('sort')) ?? 'soonest',
  };
}

const known = <T extends string>(list: readonly T[], value: string): T | null => list.find((item) => item === value) ?? null;

/** The other way round. Defaults are left out. */
export function writeFilters({ q, category, type, city, when, price, sort }: Filters): URLSearchParams {
  const address = new URLSearchParams();
  if (q) address.set('q', q);
  if (category) address.set('category', category);
  if (type) address.set('type', type);
  if (city) address.set('city', city);
  if (typeof when === 'string') address.set('when', when);
  else if (when) {
    address.set('from', when.from);
    address.set('to', when.to);
  }
  if (price) address.set('price', price);
  if (sort !== 'soonest') address.set('sort', sort);
  return address;
}

/** The same question for `GET /v1/discover`, without the cursor. */
export function discoverQuery({ q, category, type, city, when, price, sort }: Filters, now: number): string {
  const query = new URLSearchParams({ limit: String(PAGE_SIZE), sort });
  if (q) query.set('q', q);
  if (category) query.set('category', category);
  if (type) query.set('type', type);
  if (city) query.set('city', city);
  if (when) {
    const { from, to } = typeof when === 'string' ? daysOf(when, now) : when;
    query.set('from', startOf(from));
    query.set('to', startOf(addDays(to, 1)));
  }
  if (price) query.set('maxPriceMinor', String(price === 'free' ? 0 : Number(price) * 100));
  return query.toString();
}

const startOf = (day: string) => new Date(`${day}T00:00:00${INDIA}`).toISOString();

const SUNDAY = 6;
export function daysOf(when: NamedDays, now: number): DayRange {
  const today = todayIn('Asia/Kolkata', now);
  switch (when) {
    case 'today':
      return { from: today, to: today };
    case 'tomorrow':
      return { from: addDays(today, 1), to: addDays(today, 1) };
    case 'weekend': {
      const sunday = addDays(today, SUNDAY - weekday(today));
      return { from: weekday(today) === SUNDAY ? sunday : addDays(sunday, -1), to: sunday };
    }
    case 'next-weekend': {
      const saturday = addDays(today, SUNDAY - weekday(today) + 6);
      return { from: saturday, to: addDays(saturday, 1) };
    }
    case 'week':
      return { from: today, to: addDays(today, 6) };
  }
}

/** A city we can name in a title. An address can say anything, so it has to be one we know, or one with something on sale. */
export function knownCity(city: string | null, withEvents: { name: string }[]): string | null {
  if (!city) return null;
  return cityNamed(city)?.name ?? withEvents.find(({ name }) => name.toLowerCase() === city.toLowerCase())?.name ?? null;
}

export const WHEN_NAMES: Readonly<Record<NamedDays, string>> = { today: 'Today', tomorrow: 'Tomorrow', weekend: 'This weekend', 'next-weekend': 'Next weekend', week: 'Next 7 days' };
export const PRICE_NAMES: Readonly<Record<Price, string>> = { free: 'Free', '500': 'Up to ₹500', '1000': 'Up to ₹1,000', '2500': 'Up to ₹2,500' };

export const SORT_NAMES: Readonly<Record<DiscoverSort, string>> = { soonest: 'Soonest first', price: 'Lowest price first', new: 'Newly added' };

export interface SetFilter {
  key: keyof Filters;
  name: string;
  /** The filters with this one taken off. */
  without: Filters;
}

/** What narrows the list, in the order of the page. The sort does not: it hides nothing. */
export function setFilters(filters: Filters): SetFilter[] {
  const { q, category, type, city, when, price } = filters;
  return named(filters, [
    ['q', q ? `"${q}"` : null],
    ['category', category && CATEGORIES[category].many],
    ['type', type && TYPE_NAMES[type].many],
    ['city', city],
    ['when', whenName(when)],
    ['price', price && PRICE_NAMES[price]],
  ]);
}

/** What is set, and seen neither in the title nor in the search. */
export function extras(filters: Filters): SetFilter[] {
  const { price, sort } = filters;
  return named(filters, [
    ['price', price && PRICE_NAMES[price]],
    ['sort', sort === NO_FILTERS.sort ? null : SORT_NAMES[sort]],
  ]);
}

const named = (filters: Filters, names: [keyof Filters, string | null][]): SetFilter[] =>
  names.flatMap(([key, name]) => (name ? [{ key, name, without: { ...filters, [key]: NO_FILTERS[key] } }] : []));

export function whenName(when: Filters['when']): string | null {
  if (when === null) return null;
  return typeof when === 'string' ? WHEN_NAMES[when] : rangeInWords(when);
}
