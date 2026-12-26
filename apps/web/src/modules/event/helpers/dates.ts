import { daysOf, EVENT_STATUS, PLACES_LEFT } from '@kataar/shared';
import { eventDate } from '@/common/helpers/format';
import { UNBUYABLE_DATE_NOTE } from '@/modules/event/constants/dates';
import type { DayToChoose, SeriesDate } from '@/modules/event/types/helpers';

const DAYS_AT_FIRST = 12;

const canBuy = ({ status, left }: SeriesDate) =>
  status === EVENT_STATUS.ON_SALE && left !== PLACES_LEFT.NONE;

export const groupByDay = (dates: SeriesDate[], timeZone: string): DayToChoose[] =>
  [...Map.groupBy(dates, ({ startsAt }) => daysOf({ startsAt }, timeZone).first)].map(
    ([day, times]) => ({ day, times, note: noteForDay(times, timeZone) }),
  );

export const noteForDay = (allTimes: SeriesDate[], timeZone: string): string | null => {
  const times = allTimes.filter(({ cancelled }) => !cancelled);
  if (times.length === 0) {
    return UNBUYABLE_DATE_NOTE.CANCELLED;
  }
  const open = times.filter(canBuy);
  if (open.length === 0) {
    return times.some(({ left }) => left === PLACES_LEFT.NONE)
      ? UNBUYABLE_DATE_NOTE.SOLD_OUT
      : UNBUYABLE_DATE_NOTE.CLOSED;
  }
  if (open.every(({ salesOpenAt }) => salesOpenAt !== null)) {
    const { day, month } = eventDate(open[0]!.salesOpenAt!, timeZone);
    return `Opens ${day} ${month}`;
  }
  return open.every(({ left }) => left === PLACES_LEFT.FEW) ? 'Few left' : null;
};

export const selectVisibleDays = (days: DayToChoose[], chosenId: string): DayToChoose[] => {
  const chosenIndex = days.findIndex(({ times }) => times.some(({ id }) => id === chosenId));
  return chosenIndex < DAYS_AT_FIRST ? days.slice(0, DAYS_AT_FIRST) : days;
};

export const askForDate = (days: DayToChoose[]): string => {
  const weekdays = new Set(
    days.map(({ day }) =>
      new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(day)),
    ),
  );
  return days.length > 1 && weekdays.size === 1
    ? `Choose your ${[...weekdays].join('')}`
    : 'Choose your date';
};

/** The date of a day at the time of `preferredStart`: whoever wants the evening show wants it on the other day too. */
export const pickDateOnDay = (
  { times }: DayToChoose,
  preferredStart: string,
  timeZone: string,
): SeriesDate => {
  const { time } = eventDate(preferredStart, timeZone);
  const open = times.filter(canBuy);
  return (
    open.find(({ startsAt }) => eventDate(startsAt, timeZone).time === time) ??
    open[0] ??
    times.find(({ cancelled }) => !cancelled) ??
    times[0]!
  );
};

export const findNextDate = (dates: SeriesDate[]): SeriesDate | undefined =>
  dates.find(canBuy) ?? dates.find(({ cancelled }) => !cancelled) ?? dates[0];
