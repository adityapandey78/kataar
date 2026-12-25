import { daysOf } from '@kataar/shared';
import {
  addDays,
  addMonths,
  type DayRange,
  dayParts,
  daysIn,
  weekday,
} from '@/common/helpers/calendar';
import { FAR_DAYS } from '@/common/helpers/event-days';
import { plural } from '@/common/helpers/format';
import type { Option } from '@/common/helpers/listbox';
import { STRIP_DAY, type StripDay } from '@/modules/explore/constants/page';
import { ANY } from '@/modules/explore/helpers/choices';
import type { DayGroup, FoundEvent } from '@/modules/explore/helpers/days';
import type { Counts, Filters } from '@/modules/explore/types';

// A month is 'YYYY-MM'. People plan festivals by it, and travel for them.

const monthOfDay = (day: string) => day.slice(0, 7);
export const wholeMonth = (month: string): DayRange => ({
  from: `${month}-01`,
  to: addMonths(`${month}-31`, 0),
});

/** The month that was asked for. Null for any other days. */
export const monthOf = (when: Filters['when']): string | null => {
  if (when === null || typeof when === 'string') {
    return null;
  }
  const month = monthOfDay(when.from);
  const { from, to } = wholeMonth(month);
  return when.from === from && when.to === to ? month : null;
};

/** "January", or "December 2027" when the next December is another one. */
export const monthInWords = (month: string, today: string): string => {
  const { month: name, year } = dayParts(`${month}-01`);
  return `${month}-01` > addDays(today, FAR_DAYS - 31) ? `${name} ${year}` : name;
};

/** Those with festivals, and the chosen one. */
export const monthChoices = (
  months: Counts['months'],
  chosen: string | null,
  today: string,
): Option[] => {
  const isMissing = chosen !== null && months.every(({ month }) => month !== chosen);
  const all = isMissing
    ? [...months, { month: chosen, events: 0 }].toSorted((a, b) => (a.month < b.month ? -1 : 1))
    : months;
  return [
    { value: ANY, label: 'Any month' },
    ...all.map(({ month, events }) => ({
      value: month,
      label: monthInWords(month, today),
      note: events > 0 ? plural(events, 'festival') : 'Nothing yet',
    })),
  ];
};

export interface MonthGroup {
  month: string;
  events: FoundEvent[];
}

/** `firstDay`: where the list begins, and what runs already stands. */
export const monthGroups = (groups: DayGroup[], firstDay: string): MonthGroup[] => {
  const months = Map.groupBy(groups, ({ day }) => monthOfDay(day ?? firstDay));
  return [...months].map(([month, theirs]) => ({
    month,
    events: theirs.flatMap(({ events }) => events),
  }));
};

export interface Strip {
  month: string;
  days: StripDay[];
}

/** ponytail: a fair that runs for half a year would fill the page with strokes. Its dates stand on the card as well. */
const MOST_STRIPS = 3;
const SATURDAY = 5;

/** The month a festival stands under as so many days, and every month it goes on in. In another part of the world that can be the month before: the list follows the days of India. */
export const stripsOf = (
  event: Pick<FoundEvent, 'startsAt' | 'endsAt' | 'venue' | 'dates'>,
  month: string,
): Strip[] => {
  const { first, last } = daysOf(event, event.venue.timezone);
  const on = new Set(
    event.dates ??
      Array.from({ length: daysIn({ from: first, to: last }) }, (_, day) => addDays(first, day)),
  );
  const months = [...new Set([...on].map(monthOfDay))];
  const ahead = months.filter((one) => one >= month);
  return (ahead.length > 0 ? ahead : months).slice(0, MOST_STRIPS).map((one) => {
    const { from, to } = wholeMonth(one);
    const days = Array.from({ length: daysIn({ from, to }) }, (_, place) => addDays(from, place));
    return { month: one, days: days.map((day) => dayKind(day, on)) };
  });
};

const dayKind = (day: string, on: ReadonlySet<string>): Strip['days'][number] => {
  if (on.has(day)) {
    return STRIP_DAY.ON;
  }
  return weekday(day) >= SATURDAY ? STRIP_DAY.WEEKEND : STRIP_DAY.ORDINARY;
};
