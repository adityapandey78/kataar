import { addDays, dayParts, todayIn, weekday as weekdayOf } from '@/common/helpers/calendar';
import { cardDays, FAR_DAYS } from '@/common/helpers/event-days';
import { eventDate, formatDay } from '@/common/helpers/format';
import { EVENTS_OF_DAY } from '@/modules/explore/helpers/filters';
import { type Filters, NAMED_DAY, type Results } from '@/modules/explore/types';

export type FoundEvent = Results['events'][number];

export interface DayGroup {
  /** 'YYYY-MM-DD' in India. Null: what runs already. */
  day: string | null;
  /** `day` is a Saturday, and stands for the Sunday after it as well. */
  isWeekend?: true;
  events: FoundEvent[];
  /** How many there are that day, when these are not all of them. */
  all: number | null;
}

/**
 * The days that these pages go through. One that goes on on the next page is still one day, and an event that something new
 * pushed onto two pages stands once. `isCut` says whether the question asked for a few of each day only.
 */
export const dayGroups = (pages: Results[], isCut: boolean): DayGroup[] => {
  const groups = new Map<string | null, DayGroup>();
  const seen = new Set<string>();
  for (const page of pages) {
    let from = 0;
    for (const { day, shown, events: ofDay } of page.days ?? []) {
      const group = groups.get(day) ?? { day, events: [], all: null };
      for (const event of page.events.slice(from, from + shown)) {
        if (!seen.has(event.id)) {
          group.events.push(event);
        }
        seen.add(event.id);
      }
      from += shown;
      group.all = ofDay;
      groups.set(day, group);
    }
  }
  const isLastPage = pages.at(-1)?.nextCursor === null;
  // Something new can make a day shorter than six, and what stands on the next page is not missing yet
  const hasMore = ({ events, all }: DayGroup, at: number) =>
    isCut &&
    all !== null &&
    all > events.length &&
    (events.length >= EVENTS_OF_DAY || at < groups.size - 1 || isLastPage);
  return [...groups.values()]
    .map((group, at) => ({ ...group, all: hasMore(group, at) ? group.all : null }))
    .filter(({ events }) => events.length > 0);
};

export interface DayTitle {
  /** "26", or nothing for what runs already. */
  number: string | null;
  /** "Today", "Saturday" or "On now". */
  name: string;
  /** "December", or what "Today" leaves out: "Thursday, December". */
  more: string;
}

/** `now` is the server's. */
export const dayTitle = ({ day, events, isWeekend }: DayGroup, now: string): DayTitle => {
  if (day === null) {
    // The list may begin with a day to come
    const isOn = events.every(({ startsAt }) => Date.parse(startsAt) <= Date.parse(now));
    return {
      number: null,
      name: isOn ? 'On now' : 'Already on by then',
      more: 'Began before, still time to go',
    };
  }
  const today = todayIn('Asia/Kolkata', Date.parse(now));
  if (isWeekend) {
    return weekendTitle(day, today);
  }
  const { date, weekday, month, year } = dayParts(day);
  const when = day > addDays(today, FAR_DAYS) ? `${month} ${year}` : month;
  switch (day) {
    case today:
      return { number: date, name: 'Today', more: `${weekday}, ${when}` };
    case addDays(today, 1):
      return { number: date, name: 'Tomorrow', more: `${weekday}, ${when}` };
    default:
      return { number: date, name: weekday, more: when };
  }
};

const weekendTitle = (saturday: string, today: string): DayTitle => {
  const inWords = (day: string) => formatDay(`${day}T00:00:00Z`, 'UTC');
  const sunday = addDays(saturday, 1);
  const from =
    sunday.slice(0, 7) === saturday.slice(0, 7)
      ? inWords(saturday).replace(/ \D+$/, '')
      : inWords(saturday);
  const year = saturday > addDays(today, FAR_DAYS) ? ` ${sunday.slice(0, 4)}` : '';
  const thisOne = addDays(today, 5 - weekdayOf(today));
  const names = new Map([
    [thisOne, 'This weekend'],
    [addDays(thisOne, 7), 'Next weekend'],
  ]);
  return {
    number: dayParts(saturday).date,
    name: names.get(saturday) ?? 'Weekend',
    more: `${from} and ${inWords(sunday)}${year}`,
  };
};

/** The list of that day alone, where all of its events stand. */
export const onlyDay = (filters: Filters, day: string, now: string): Filters => {
  const today = todayIn('Asia/Kolkata', Date.parse(now));
  switch (day) {
    case today:
      return { ...filters, when: NAMED_DAY.TODAY };
    case addDays(today, 1):
      return { ...filters, when: NAMED_DAY.TOMORROW };
    default:
      return { ...filters, when: { from: day, to: day } };
  }
};

/** Beside a day that is already said. */
export const whenOnDay = (event: FoundEvent, day: string | null, now: string): string =>
  cardDays(event, now, { dayIsSaid: day !== null });

/** The same on a card in a list. Under a weekend it says which of the two days, and the time goes with the place. */
export const cardWords = (
  event: FoundEvent,
  { day, isWeekend }: Pick<DayGroup, 'day' | 'isWeekend'>,
  now: string,
): { when: string; time?: string } => {
  if (!isWeekend) {
    return { when: whenOnDay(event, day, now) };
  }
  return {
    when: cardDays(event, now, { timeIsSaid: true }),
    time: eventDate(event.startsAt, event.venue.timezone).time,
  };
};
