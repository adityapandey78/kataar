import {
  DISCOVER_SORT,
  type DiscoverSort,
  EVENT_CATEGORY,
  isListOfOutings,
  TYPE_NAMES,
} from '@kataar/shared';
import { INDIA_TIME_ZONE } from '@/common/constants/time';
import { dayInWords, todayIn } from '@/common/helpers/calendar';
import { formatCount } from '@/common/helpers/format';
import { CATEGORY_TEXTS } from '@/modules/explore/constants/category-texts';
import { TITLE_PART } from '@/modules/explore/constants/page';
import { describeDays, toDayRange } from '@/modules/explore/helpers/day-range';
import { findWholeMonth, formatMonth } from '@/modules/explore/helpers/months';
import type { Counts, Filters } from '@/modules/explore/types/explore';
import type { TitleFilters, TitlePart } from '@/modules/explore/types/helpers';

/** What was not chosen stands last. `cityName` is null when no city was chosen, and when nobody knows it: then we do not repeat what an address says. `now` is the server's, or a phone with a wrong clock names the wrong year. `isByMonth`: nobody asks on which day a festival is before asking in which month. */
export const buildTitleParts = (
  filters: TitleFilters,
  cityName: string | null,
  now: number,
  isByMonth = false,
): TitlePart[] => {
  const subject = describeSubject(filters);
  const days = describeTitleDays(filters, now);
  const place = buildPlacePart(filters, cityName);
  if (!subject && days) {
    return [
      { part: TITLE_PART.WHEN, connector: '', text: days, isChosen: true },
      place,
      { part: TITLE_PART.WHAT, connector: ', ', text: 'all events', isChosen: false },
    ];
  }
  const anyDays = isByMonth ? 'any month' : 'any day';
  return [
    { part: TITLE_PART.WHAT, connector: '', text: subject ?? "What's on", isChosen: true },
    place,
    {
      part: TITLE_PART.WHEN,
      connector: ', ',
      text: days ? withoutCapital(days) : anyDays,
      isChosen: days !== null,
    },
  ];
};

const describeSubject = ({ category, type }: TitleFilters): string | null => {
  if (type) {
    return TYPE_NAMES[type].many;
  }
  return category && CATEGORY_TEXTS[category].title;
};

const describeTitleDays = ({ category, when }: TitleFilters, now: number): string | null => {
  const month = category === EVENT_CATEGORY.FESTIVAL ? findWholeMonth(when) : null;
  return month ? `in ${formatMonth(month, todayIn(INDIA_TIME_ZONE, now))}` : describeDays(when);
};

const buildPlacePart = (filters: TitleFilters, cityName: string | null): TitlePart => {
  const part = TITLE_PART.WHERE;
  if (cityName) {
    const connector = isListOfOutings(filters) ? ' near ' : ' in ';
    return { part, connector, text: cityName, isChosen: true };
  }
  const isUnknownCity = filters.city !== null;
  const text = isUnknownCity ? 'somewhere' : 'across India';
  return { part, connector: ' ', text, isChosen: isUnknownCity };
};

/** "This weekend", "Today" and "Next 7 days", in the middle of a sentence. */
const withoutCapital = (days: string) =>
  days.replace(/^[TN]/, (firstLetter) => firstLetter.toLowerCase());

export const joinTitleParts = (parts: TitlePart[]): string =>
  parts.map(({ connector, text, isChosen }) => (isChosen ? connector + text : '')).join('');

export const PICKED_DESCRIPTION = 'Chosen by a person. Nobody paid for it.';

export const describeList = (
  {
    category,
    when,
    picked = false,
  }: Pick<Filters, 'category' | 'when'> & Partial<Pick<Filters, 'picked'>>,
  now: number,
  isByMonth = false,
): string | null => {
  if (picked) {
    return PICKED_DESCRIPTION;
  }
  if (isByMonth) {
    return 'Which one, when and where, month by month. So the train is booked before it is full.';
  }
  if (category) {
    return CATEGORY_TEXTS[category].about;
  }
  if (typeof when !== 'string') {
    return null;
  }
  const { from, to } = toDayRange(when, now);
  return from === to ? dayInWords(from) : `${dayInWords(from)} to ${dayInWords(to)}`;
};

export const describeFewEvents = (total: number, city: string, hasOtherCities: boolean): string => {
  if (total === 1) {
    return `One event in ${city} right now. New ones show here as soon as they go on sale.`;
  }
  return `${total} events in ${city}, soonest first.${hasOtherCities ? ' More from other cities below.' : ''}`;
};

const ORDER_TEXTS: Readonly<Record<DiscoverSort, string>> = {
  [DISCOVER_SORT.SOONEST]: 'soonest first',
  [DISCOVER_SORT.PRICE]: 'lowest price first',
  [DISCOVER_SORT.NEW]: 'newest first',
};

/** "588 events in 62 cities, soonest first" */
export const describeEventCount = (
  { total, cities }: Counts,
  { city, sort }: Pick<Filters, 'city' | 'sort'>,
): string => {
  if (total === 0) {
    return 'No events';
  }
  if (total === 1) {
    return '1 event';
  }
  const inCities = !city && cities.length > 1 ? ` in ${formatCount(cities.length)} cities` : '';
  return `${formatCount(total)} events${inCities}, ${ORDER_TEXTS[sort]}`;
};
