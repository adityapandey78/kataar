import { INDIA_TIME_ZONE } from '@/common/constants/time';
import { addDays, dayParts, todayIn, weekday as weekdayOf } from '@/common/helpers/calendar';
import { cardDatesText, FAR_DAYS } from '@/common/helpers/event-days';
import { eventDate, formatCalendarDay } from '@/common/helpers/format';
import { EVENTS_PER_DAY, NAMED_DAY } from '@/modules/explore/constants/filters';
import { SATURDAY } from '@/modules/explore/constants/weekdays';
import type { Filters, Results } from '@/modules/explore/types/explore';
import type { DayGroup, DayTitle, FoundEvent } from '@/modules/explore/types/helpers';

/** `hasDayLimit` says whether the API was asked for a few of each day only. */
export const groupByDay = (pages: Results[], hasDayLimit: boolean): DayGroup[] => {
  const groups = collectDays(pages);
  const isLastPage = pages.at(-1)?.nextCursor === null;
  const isMissingEvents = ({ events, totalCount }: DayGroup, index: number) => {
    // Something new can make a day shorter than six, and what stands on the next page is not missing yet
    const isDayComplete =
      events.length >= EVENTS_PER_DAY || index < groups.length - 1 || isLastPage;
    return hasDayLimit && isDayComplete && totalCount !== null && totalCount > events.length;
  };
  return groups
    .map((group, index) => ({
      ...group,
      totalCount: isMissingEvents(group, index) ? group.totalCount : null,
    }))
    .filter(({ events }) => events.length > 0);
};

/** A day that goes on on the next page is still one day, and an event that something new pushed onto two pages stands once. */
const collectDays = (pages: Results[]): DayGroup[] => {
  const groups = new Map<string | null, DayGroup>();
  const seenIds = new Set<string>();
  for (const page of pages) {
    let firstOfDay = 0;
    for (const { day, shown, events: totalCount } of page.days ?? []) {
      const group = groups.get(day) ?? { day, events: [], totalCount };
      for (const event of page.events.slice(firstOfDay, firstOfDay + shown)) {
        if (!seenIds.has(event.id)) {
          group.events.push(event);
        }
        seenIds.add(event.id);
      }
      firstOfDay += shown;
      group.totalCount = totalCount;
      groups.set(day, group);
    }
  }
  return [...groups.values()];
};

/** `now` is the server's. */
export const buildDayTitle = ({ day, events, isWeekend }: DayGroup, now: string): DayTitle => {
  if (day === null) {
    // The list may begin with a day to come
    const haveAllStarted = events.every(({ startsAt }) => Date.parse(startsAt) <= Date.parse(now));
    return {
      number: null,
      name: haveAllStarted ? 'On now' : 'Already on by then',
      detail: 'Began before, still time to go',
    };
  }
  const today = todayIn(INDIA_TIME_ZONE, Date.parse(now));
  if (isWeekend) {
    return buildWeekendTitle(day, today);
  }
  const { date, weekday, month, year } = dayParts(day);
  const monthText = isFarAway(day, today) ? `${month} ${year}` : month;
  switch (day) {
    case today:
      return { number: date, name: 'Today', detail: `${weekday}, ${monthText}` };
    case addDays(today, 1):
      return { number: date, name: 'Tomorrow', detail: `${weekday}, ${monthText}` };
    default:
      return { number: date, name: weekday, detail: monthText };
  }
};

const isFarAway = (day: string, today: string) => day > addDays(today, FAR_DAYS);

const buildWeekendTitle = (saturday: string, today: string): DayTitle => {
  const sunday = addDays(saturday, 1);
  const year = isFarAway(saturday, today) ? ` ${sunday.slice(0, 4)}` : '';
  return {
    number: dayParts(saturday).date,
    name: nameWeekend(saturday, today),
    detail: `${weekendStartText(saturday, sunday)} and ${formatCalendarDay(sunday)}${year}`,
  };
};

const nameWeekend = (saturday: string, today: string): string => {
  const thisSaturday = addDays(today, SATURDAY - weekdayOf(today));
  switch (saturday) {
    case thisSaturday:
      return 'This weekend';
    case addDays(thisSaturday, 7):
      return 'Next weekend';
    default:
      return 'Weekend';
  }
};

/** "Sat 26", or "Sat 31 Jan" when the Sunday is in another month. */
const weekendStartText = (saturday: string, sunday: string): string => {
  const isSameMonth = sunday.slice(0, 7) === saturday.slice(0, 7);
  const text = formatCalendarDay(saturday);
  return isSameMonth ? text.replace(/ \D+$/, '') : text;
};

export const filterByDay = (filters: Filters, day: string, now: string): Filters => {
  const today = todayIn(INDIA_TIME_ZONE, Date.parse(now));
  switch (day) {
    case today:
      return { ...filters, when: NAMED_DAY.TODAY };
    case addDays(today, 1):
      return { ...filters, when: NAMED_DAY.TOMORROW };
    default:
      return { ...filters, when: { from: day, to: day } };
  }
};

export const dateTextOnDay = (event: FoundEvent, day: string | null, now: string): string =>
  cardDatesText(event, now, { omitDay: day !== null });

export const buildCardDateTexts = (
  event: FoundEvent,
  { day, isWeekend }: Pick<DayGroup, 'day' | 'isWeekend'>,
  now: string,
): { dateText: string; timeText?: string } => {
  if (!isWeekend) {
    return { dateText: dateTextOnDay(event, day, now) };
  }
  return {
    dateText: cardDatesText(event, now, { omitTime: true }),
    timeText: eventDate(event.startsAt, event.venue.timezone).time,
  };
};
