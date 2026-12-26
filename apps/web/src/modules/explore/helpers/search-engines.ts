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
import { buildTitleParts, joinTitleParts } from '@/modules/explore/helpers/title';
import type { Counts, Filters } from '@/modules/explore/types/explore';

/** "Pune". A list with fewer events is no answer to a search. It still opens. */
const MIN_EVENTS_FOR_ONE_WORD = 5;
/** "Comedy in Pune". Whoever asks for that is glad about three. */
const MIN_EVENTS_FOR_TWO_WORDS = 3;

/**
 * Whether search engines should know this list: "Pune", "Comedy" or "Comedy in Pune", and nothing finer, or they would have millions of lists of the same.
 * `eventCount` is null when nobody could count: an outage must not take a list off every search engine.
 */
export const isForSearchEngines = (filters: Filters, eventCount: number | null): boolean => {
  const href = exploreHref(filters);
  if (href.includes('?')) {
    return false;
  }
  const wordCount = href.split('/').length - 2;
  switch (wordCount) {
    case 0:
      return true;
    case 1:
      return eventCount === null || eventCount >= MIN_EVENTS_FOR_ONE_WORD;
    case 2:
      return eventCount === null || eventCount >= MIN_EVENTS_FOR_TWO_WORDS;
    default:
      return false;
  }
};

export const listsForSearchEngines = (groups: OnSaleGroup[]): string[] => {
  const lists = new Map<string, { filters: Filters; eventCount: number }>();
  for (const group of groups) {
    for (const filters of listFiltersOfGroup(group)) {
      const href = exploreHref(filters);
      const countBefore = lists.get(href)?.eventCount ?? 0;
      const groupCount = isListOfOutings(filters) ? group.outings : group.events;
      lists.set(href, { filters, eventCount: countBefore + groupCount });
    }
  }
  const hrefs = [...lists]
    .filter(([, { filters, eventCount }]) => isForSearchEngines(filters, eventCount))
    .map(([href]) => href);
  return [...new Set([ROUTE.EXPLORE, ...hrefs])];
};

const listFiltersOfGroup = ({ city, category, type }: OnSaleGroup): Filters[] => {
  const secondCategory = type && SECOND_CATEGORY[type];
  const kinds: Partial<Filters>[] = [
    {},
    { category },
    ...(secondCategory ? [{ category: secondCategory }] : []),
    ...(type ? [{ type }] : []),
  ];
  const places = city ? [null, city] : [null];
  return places.flatMap((place) => kinds.map((kind) => ({ ...NO_FILTERS, ...kind, city: place })));
};

/** A search engine cuts off the rest. " | Kataar" comes behind it. */
const MAX_TITLE_LENGTH = 60 - ' | Kataar'.length;

export const searchTitle = (
  filters: Filters,
  city: string | null,
  now: number,
  isByMonth = false,
): string => {
  const { title, extra = '' } = buildSearchTitle(filters, city, now, isByMonth);
  const wholeTitle = title + extra;
  return wholeTitle.length > MAX_TITLE_LENGTH ? title : wholeTitle;
};

const buildSearchTitle = (
  filters: Filters,
  city: string | null,
  now: number,
  isByMonth: boolean,
): { title: string; extra?: string } => {
  const { q, category, type, when, price } = filters;
  const inCity = city ? ` in ${city}` : '';
  const pageTitle = joinTitleParts(buildTitleParts(filters, city, now));
  // Not the words: anybody can write a link, and in a chat they would stand under our name
  if (q) {
    return { title: city ? `Search${inCity}` : 'Search across India' };
  }
  if (price === PRICE.FREE && !category && !type && !when) {
    return { title: `Free events${inCity}`, extra: ': what you can go to' };
  }
  if (isByMonth && !when) {
    return { title: `Festivals in ${city ?? 'India'} by month` };
  }
  if (category === EVENT_CATEGORY.OUTDOORS && !when) {
    return { title: `Treks, camps and walks ${city ? `near ${city}` : 'across India'}` };
  }
  if (when) {
    return category || type ? { title: pageTitle } : { title: pageTitle, extra: ": what's on" };
  }
  if (category || type) {
    return { title: pageTitle, extra: ': dates and tickets' };
  }
  return { title: city ? pageTitle : "What's on across India", extra: ': events and tickets' };
};

const MAX_CATEGORIES_NAMED = 3;

export const searchDescription = (
  { category, type }: Filters,
  city: string | null,
  counts: Counts | null,
): string => {
  const cityPreposition = isListOfOutings({ category, type }) ? 'near' : 'in';
  const place = city ? `${cityPreposition} ${city}` : 'across India';
  const kind = (type && TYPE_NAMES[type].many) ?? (category && CATEGORY_TEXTS[category].title);
  if (kind) {
    return `${kind} ${place}, soonest first. See dates, prices and what is left, and book on Kataar.`;
  }
  return `${describeOffer(counts)} ${place}. See dates, prices and what is left, and book on Kataar.`;
};

const describeOffer = (counts: Counts | null): string => {
  const names = (counts?.categories ?? [])
    .filter(({ category }) => category !== EVENT_CATEGORY.OTHER)
    .map(({ category }) => CATEGORIES[category].many);
  if (names.length <= MAX_CATEGORIES_NAMED) {
    return 'Concerts, comedy, workshops and more';
  }
  const [first, ...others] = names.slice(0, MAX_CATEGORIES_NAMED);
  return `${[first, ...others.map((name) => name.toLowerCase())].join(', ')} and more`;
};
