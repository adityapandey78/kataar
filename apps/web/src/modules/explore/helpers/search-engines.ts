import {
  EVENT_CATEGORY,
  isListOfOutings,
  type OnSaleGroup,
  SECOND_CATEGORY,
  TYPE_NAMES,
} from '@kataar/shared';
import { CATEGORIES } from '@/common/constants/categories';
import { ROUTE } from '@/common/constants/routes';
import { CATEGORY_TEXTS } from '@/modules/explore/constants/category-texts';
import { PRICE } from '@/modules/explore/constants/filters';
import { exploreHref } from '@/modules/explore/helpers/address';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import { titleParts, titleText } from '@/modules/explore/helpers/title';
import type { Counts, Filters } from '@/modules/explore/types/explore';

/** A list with less in it is no answer to a search. It still opens. */
const FEWEST_FOR_ONE = 5;
/** Whoever asks for comedy in Pune is glad about three. */
const FEWEST_FOR_TWO = 3;

/**
 * Whether search engines should know this list: "Pune", "Comedy" or "Comedy in Pune", and nothing finer, or they would have millions of lists of the same.
 * `total` is null when nobody could count: an outage must not take a list off every search engine.
 */
export const isForSearchEngines = (filters: Filters, total: number | null): boolean => {
  const href = exploreHref(filters);
  if (href.includes('?')) {
    return false;
  }
  const words = href.split('/').length - 2;
  switch (words) {
    case 0:
      return true;
    case 1:
      return total === null || total >= FEWEST_FOR_ONE;
    case 2:
      return total === null || total >= FEWEST_FOR_TWO;
    default:
      return false;
  }
};

/** The addresses of all lists for search engines, for our sitemap: every kind, every city, and every kind in every city. */
export const listsForSearchEngines = (groups: OnSaleGroup[]): string[] => {
  const lists = new Map<string, { filters: Filters; events: number }>();
  for (const { city, category, type, events, outings } of groups) {
    const second = type && SECOND_CATEGORY[type];
    const kinds: Partial<Filters>[] = [
      {},
      { category },
      ...(second ? [{ category: second }] : []),
      ...(type ? [{ type }] : []),
    ];
    for (const place of city ? [null, city] : [null]) {
      for (const kind of kinds) {
        const filters = { ...NO_FILTERS, ...kind, city: place };
        const href = exploreHref(filters);
        lists.set(href, {
          filters,
          events: (lists.get(href)?.events ?? 0) + (isListOfOutings(kind) ? outings : events),
        });
      }
    }
  }
  return [
    ROUTE.EXPLORE,
    ...[...lists].flatMap(([href, { filters, events }]) =>
      href !== ROUTE.EXPLORE && isForSearchEngines(filters, events) ? [href] : [],
    ),
  ];
};

/** What a search engine shows of it, and it cuts off the rest. " | Kataar" comes behind it. */
const LONGEST_TITLE = 60 - ' | Kataar'.length;

/** What somebody would search for. The page itself says the same in fewer words. */
export const searchTitle = (
  filters: Filters,
  city: string | null,
  now: number,
  byMonth = false,
): string => {
  const [title, more] = titleAndMore(filters, city, now, byMonth);
  return title.length + more.length > LONGEST_TITLE ? title : title + more;
};

const titleAndMore = (
  filters: Filters,
  city: string | null,
  now: number,
  byMonth: boolean,
): [title: string, more: string] => {
  const { q, category, type, when, price } = filters;
  const inCity = city ? ` in ${city}` : '';
  const title = titleText(titleParts(filters, city, now));
  // Not the words: anybody can write a link, and in a chat they would stand under our name
  if (q) {
    return [`Search${city ? inCity : ' across India'}`, ''];
  }
  if (price === PRICE.FREE && !category && !type && !when) {
    return [`Free events${inCity}`, ': what you can go to'];
  }
  if (byMonth && !when) {
    return [`Festivals in ${city ?? 'India'} by month`, ''];
  }
  if (category === EVENT_CATEGORY.OUTDOORS && !when) {
    return [`Treks, camps and walks ${city ? `near ${city}` : 'across India'}`, ''];
  }
  if (when) {
    return [title, category || type ? '' : ": what's on"];
  }
  if (category || type) {
    return [title, ': dates and tickets'];
  }
  return [city ? title : "What's on across India", ': events and tickets'];
};

const NAMED = 3;

/** The two lines under it. They name only what there is. */
export const searchText = (
  { category, type }: Filters,
  city: string | null,
  counts: Counts | null,
): string => {
  const inCity = city
    ? ` ${isListOfOutings({ category, type }) ? 'near' : 'in'} ${city}`
    : ' across India';
  const kind = (type && TYPE_NAMES[type].many) ?? (category && CATEGORY_TEXTS[category].title);
  if (kind) {
    return `${kind}${inCity}, soonest first. See dates, prices and what is left, and book on Kataar.`;
  }
  const names = (counts?.categories ?? [])
    .filter((count) => count.category !== EVENT_CATEGORY.OTHER)
    .map((count) => CATEGORIES[count.category].many);
  const what =
    names.length > NAMED
      ? `${[names[0], ...names.slice(1, NAMED).map((name) => name.toLowerCase())].join(', ')} and more`
      : 'Concerts, comedy, workshops and more';
  return `${what}${inCity}. See dates, prices and what is left, and book on Kataar.`;
};
