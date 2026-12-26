import {
  ASKED_SETTINGS,
  DISCOVER_SORT,
  DISCOVER_SORTS,
  EVENT_CATEGORIES,
  EVENT_TYPES,
  LANGUAGES,
  OUTING_LEVELS,
  QUERY_FLAG,
} from '@kataar/shared';
import type { DiscoverQuestion } from '../types/explore.ts';

const EVENTS_ON_PAGE = 24;
const MOST_ON_PAGE = 100;
/** The last day that a date can hold has no day after it. */
const LAST_MOMENT = Date.UTC(3000, 0);

/** What makes no sense is passed over: the page that asks has checked it already. */
export const readQuestion = (query: URLSearchParams): DiscoverQuestion => {
  const oneOf = <T extends string>(name: string, known: readonly T[]): T | null =>
    known.find((value) => value === query.get(name)) ?? null;
  const momentOf = (name: string): Date | null => {
    const at = Date.parse(query.get(name) ?? '');
    return at > 0 && at < LAST_MOMENT ? new Date(at) : null;
  };
  const numberOf = (name: string): number | null => {
    const value = Number(query.get(name) ?? NaN);
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  };
  const isAsked = (name: string) => query.get(name) === QUERY_FLAG.TRUE;
  return {
    q: query.get('q')?.trim() || null,
    category: oneOf('category', EVENT_CATEGORIES),
    type: oneOf('type', EVENT_TYPES),
    city: query.get('city')?.trim() || null,
    from: momentOf('from'),
    to: momentOf('to'),
    maxPriceMinor: numberOf('maxPriceMinor'),
    language: oneOf('language', LANGUAGES),
    setting: oneOf('setting', ASKED_SETTINGS),
    isForChildren: isAsked('forChildren'),
    level: oneOf('level', OUTING_LEVELS),
    isPicked: isAsked('picked'),
    perDay: numberOf('perDay') || Infinity,
    sort: oneOf('sort', DISCOVER_SORTS) ?? DISCOVER_SORT.SOONEST,
    limit: Math.min(numberOf('limit') || EVENTS_ON_PAGE, MOST_ON_PAGE),
    cursor: numberOf('cursor') ?? 0,
  };
};
