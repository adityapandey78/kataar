import { type DiscoverSort, TYPE_NAMES } from '@kataar/shared';
import { type DayRange, dayInWords } from '@/common/helpers/calendar';
import { formatCount } from '@/common/helpers/format';
import { CATEGORY_TEXTS } from '@/modules/explore/constants/category-texts';
import { daysOf, whenName } from '@/modules/explore/helpers/filters';
import type { Counts, Filters } from '@/modules/explore/types';

export interface TitlePart {
  part: 'what' | 'where' | 'when';
  /** What joins it to the part before. It is no part of the word that can be pressed. */
  before: string;
  words: string;
  /** False: nothing was chosen, and it says so in grey. */
  set: boolean;
}

/**
 * The list as a sentence, and each part of it can be pressed: "Comedy in Pune, any day". What was not chosen stands last.
 * `city` is the name we know for it. Null: none was chosen, or nobody knows it, and then we do not repeat what an address says.
 */
export function titleParts({ category, type, city: asked, when }: Pick<Filters, 'category' | 'type' | 'city' | 'when'>, city: string | null): TitlePart[] {
  const what = type ? TYPE_NAMES[type].many : category && CATEGORY_TEXTS[category].title;
  const day = whenName(when);
  const where: TitlePart = city ? { part: 'where', before: ' in ', words: city, set: true } : { part: 'where', before: ' ', words: asked ? 'somewhere' : 'across India', set: asked !== null };
  if (!what && day) return [{ part: 'when', before: '', words: day, set: true }, where, { part: 'what', before: ', ', words: 'all events', set: false }];
  return [
    { part: 'what', before: '', words: what ?? "What's on", set: true },
    where,
    { part: 'when', before: ', ', words: day ? day.replace(/^[TN]/, (letter) => letter.toLowerCase()) : 'any day', set: day !== null },
  ];
}

/** For the browser's tab and for search engines, which need no "any day". */
export const titleText = (parts: TitlePart[]): string => parts.map(({ before, words, set }) => (set ? before + words : '')).join('');

/** Which days are meant by "this weekend", or what a category is about. */
export function aboutList({ category, when }: Pick<Filters, 'category' | 'when'>, now = Date.now()): string | null {
  if (category) return CATEGORY_TEXTS[category].about;
  if (typeof when !== 'string') return null;
  return daysInWords(daysOf(when, now));
}

const daysInWords = ({ from, to }: DayRange) => (from === to ? dayInWords(from) : `${dayInWords(from)} to ${dayInWords(to)}`);

const ORDER: Readonly<Record<DiscoverSort, string>> = { soonest: 'soonest first', price: 'lowest price first', new: 'newest first' };

/** Above a handful, where the rest of the page is about other cities. */
export function fewInWords(total: number, city: string, hasOthers: boolean): string {
  if (total === 1) return `One event in ${city} right now. New ones show here as soon as they go on sale.`;
  return `${total} events in ${city}, soonest first.${hasOthers ? ' More from other cities below.' : ''}`;
}

/** "588 events in 62 cities, soonest first" */
export function countInWords({ total, cities }: Counts, { city, sort }: Pick<Filters, 'city' | 'sort'>): string {
  if (total === 0) return 'No events';
  if (total === 1) return '1 event';
  const places = !city && cities.length > 1 ? ` in ${formatCount(cities.length)} cities` : '';
  return `${formatCount(total)} events${places}, ${ORDER[sort]}`;
}
