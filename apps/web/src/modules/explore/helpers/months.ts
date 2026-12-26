import { daysOf } from '@kataar/shared';
import { addDays, addMonths, dayParts, countDays, weekday } from '@/common/helpers/calendar';
import { FAR_DAYS } from '@/common/helpers/event-days';
import { plural } from '@/common/helpers/format';
import type { DayRange, Option } from '@/common/types/helpers';
import { STRIP_DAY, type StripDay } from '@/modules/explore/constants/page';
import { SATURDAY } from '@/modules/explore/constants/weekdays';
import { ANY } from '@/modules/explore/helpers/choices';
import type { Counts, Filters } from '@/modules/explore/types/explore';
import type { DayGroup, FoundEvent, MonthGroup, StripMonth } from '@/modules/explore/types/helpers';

// A month is 'YYYY-MM'. People plan festivals by it, and travel for them.

/** ponytail: a fair that runs for half a year would fill the page with strokes. Its dates stand on the card as well. */
const MAX_STRIPS = 3;

const toMonth = (day: string) => day.slice(0, 7);

export const getMonthRange = (month: string): DayRange => ({
  from: `${month}-01`,
  to: addMonths(`${month}-31`, 0),
});

export const findWholeMonth = (when: Filters['when']): string | null => {
  if (when === null || typeof when === 'string') {
    return null;
  }
  const month = toMonth(when.from);
  const { from, to } = getMonthRange(month);
  return when.from === from && when.to === to ? month : null;
};

/** "January", or "December 2027" when the next December is another one. */
export const formatMonth = (month: string, today: string): string => {
  const { month: name, year } = dayParts(`${month}-01`);
  const isFarAway = `${month}-01` > addDays(today, FAR_DAYS - 31);
  return isFarAway ? `${name} ${year}` : name;
};

export const monthChoices = (
  months: Counts['months'],
  chosenMonth: string | null,
  today: string,
): Option[] => {
  const isChosenMissing =
    chosenMonth !== null && months.every(({ month }) => month !== chosenMonth);
  const offeredMonths = isChosenMissing
    ? [...months, { month: chosenMonth, events: 0 }].toSorted((a, b) =>
        a.month < b.month ? -1 : 1,
      )
    : months;
  return [
    { value: ANY, label: 'Any month' },
    ...offeredMonths.map(({ month, events }) => ({
      value: month,
      label: formatMonth(month, today),
      note: events > 0 ? plural(events, 'festival') : 'Nothing yet',
    })),
  ];
};

/** What runs already has no day, and stands in the month of `firstDay`, where the list begins. */
export const groupByMonth = (dayGroups: DayGroup[], firstDay: string): MonthGroup[] => {
  const months = Map.groupBy(dayGroups, ({ day }) => toMonth(day ?? firstDay));
  return [...months].map(([month, groups]) => ({
    month,
    events: groups.flatMap(({ events }) => events),
  }));
};

/**
 * The days of the month a festival stands under, and of every month it goes on in. In another part of the world that can be the month
 * before: the list follows the days of India.
 */
export const buildMonthStrips = (
  event: Pick<FoundEvent, 'startsAt' | 'endsAt' | 'venue' | 'dates'>,
  listMonth: string,
): StripMonth[] => {
  const { first, last } = daysOf(event, event.venue.timezone);
  const eventDays = new Set(event.dates ?? listDays({ from: first, to: last }));
  const eventMonths = [...new Set([...eventDays].map(toMonth))];
  const monthsAhead = eventMonths.filter((month) => month >= listMonth);
  const shownMonths = monthsAhead.length > 0 ? monthsAhead : eventMonths;
  return shownMonths.slice(0, MAX_STRIPS).map((month) => ({
    month,
    days: listDays(getMonthRange(month)).map((day) => toStripDay(day, eventDays)),
  }));
};

const listDays = (range: DayRange): string[] =>
  Array.from({ length: countDays(range) }, (_, index) => addDays(range.from, index));

const toStripDay = (day: string, eventDays: ReadonlySet<string>): StripDay => {
  if (eventDays.has(day)) {
    return STRIP_DAY.ON;
  }
  return weekday(day) >= SATURDAY ? STRIP_DAY.WEEKEND : STRIP_DAY.ORDINARY;
};
