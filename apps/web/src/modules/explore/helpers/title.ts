import {
  DISCOVER_SORT,
  type DiscoverSort,
  EVENT_CATEGORY,
  isListOfOutings,
  TYPE_NAMES,
} from '@kataar/shared';
import { type DayRange, dayInWords, todayIn } from '@/common/helpers/calendar';
import { formatCount } from '@/common/helpers/format';
import { CATEGORY_TEXTS } from '@/modules/explore/constants/category-texts';
import { TITLE_PART, type TitlePartName } from '@/modules/explore/constants/page';
import { daysOf, whenName } from '@/modules/explore/helpers/filters';
import { monthInWords, monthOf } from '@/modules/explore/helpers/months';
import type { Counts, Filters } from '@/modules/explore/types';

export interface TitlePart {
  part: TitlePartName;
  /** What joins it to the part before. It is no part of the word that can be pressed. */
  before: string;
  words: string;
  /** False: nothing was chosen, and it says so in grey. */
  set: boolean;
}

/**
 * The list as a sentence, and each part of it can be pressed: "Comedy in Pune, any day". What was not chosen stands last.
 * `city` is the name we know for it. Null: none was chosen, or nobody knows it, and then we do not repeat what an address says.
 * `now`: the server's, or a phone with a wrong clock names the wrong year. `byMonth`: nobody asks on which day a festival is before asking in which month.
 */
export const titleParts = (
  { category, type, city: asked, when }: Pick<Filters, 'category' | 'type' | 'city' | 'when'>,
  city: string | null,
  now: number,
  byMonth = false,
): TitlePart[] => {
  const what = type ? TYPE_NAMES[type].many : category && CATEGORY_TEXTS[category].title;
  const month = category === EVENT_CATEGORY.FESTIVAL ? monthOf(when) : null;
  const day = month ? `in ${monthInWords(month, todayIn('Asia/Kolkata', now))}` : whenName(when);
  const where: TitlePart = city
    ? {
        part: TITLE_PART.WHERE,
        before: isListOfOutings({ category, type }) ? ' near ' : ' in ',
        words: city,
        set: true,
      }
    : {
        part: TITLE_PART.WHERE,
        before: ' ',
        words: asked ? 'somewhere' : 'across India',
        set: asked !== null,
      };
  if (!what && day) {
    return [
      { part: TITLE_PART.WHEN, before: '', words: day, set: true },
      where,
      { part: TITLE_PART.WHAT, before: ', ', words: 'all events', set: false },
    ];
  }
  return [
    { part: TITLE_PART.WHAT, before: '', words: what ?? "What's on", set: true },
    where,
    {
      part: TITLE_PART.WHEN,
      before: ', ',
      words: day
        ? day.replace(/^[TN]/, (letter) => letter.toLowerCase())
        : `any ${byMonth ? 'month' : 'day'}`,
      set: day !== null,
    },
  ];
};

/** For the browser's tab and for search engines, which need no "any day". */
export const titleText = (parts: TitlePart[]): string =>
  parts.map(({ before, words, set }) => (set ? before + words : '')).join('');

export const PICKED_ABOUT = 'Chosen by a person. Nobody paid for it.';

/** Which days are meant by "this weekend", or what a category is about. */
export const aboutList = (
  {
    category,
    when,
    picked = false,
  }: Pick<Filters, 'category' | 'when'> & Partial<Pick<Filters, 'picked'>>,
  now: number,
  byMonth = false,
): string | null => {
  if (picked) {
    return PICKED_ABOUT;
  }
  if (byMonth) {
    return 'Which one, when and where, month by month. So the train is booked before it is full.';
  }
  if (category) {
    return CATEGORY_TEXTS[category].about;
  }
  if (typeof when !== 'string') {
    return null;
  }
  return daysInWords(daysOf(when, now));
};

const daysInWords = ({ from, to }: DayRange) =>
  from === to ? dayInWords(from) : `${dayInWords(from)} to ${dayInWords(to)}`;

const ORDER: Readonly<Record<DiscoverSort, string>> = {
  [DISCOVER_SORT.SOONEST]: 'soonest first',
  [DISCOVER_SORT.PRICE]: 'lowest price first',
  [DISCOVER_SORT.NEW]: 'newest first',
};

/** Above a handful, where the rest of the page is about other cities. */
export const fewInWords = (total: number, city: string, hasOthers: boolean): string => {
  if (total === 1) {
    return `One event in ${city} right now. New ones show here as soon as they go on sale.`;
  }
  return `${total} events in ${city}, soonest first.${hasOthers ? ' More from other cities below.' : ''}`;
};

/** "588 events in 62 cities, soonest first" */
export const countInWords = (
  { total, cities }: Counts,
  { city, sort }: Pick<Filters, 'city' | 'sort'>,
): string => {
  if (total === 0) {
    return 'No events';
  }
  if (total === 1) {
    return '1 event';
  }
  const places = !city && cities.length > 1 ? ` in ${formatCount(cities.length)} cities` : '';
  return `${formatCount(total)} events${places}, ${ORDER[sort]}`;
};
