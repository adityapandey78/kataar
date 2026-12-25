import { daysOf, EVENT_STATUS, PLACES_LEFT } from '@kataar/shared';
import { eventDate } from '@/common/helpers/format';
import type { SeriesDates } from '@/common/types/event';
import { DAY_NOTE } from '@/modules/event/constants/dates';

export type SeriesDate = SeriesDates['dates'][number];

export interface DayToChoose {
  /** 'YYYY-MM-DD' at the venue. */
  day: string;
  times: SeriesDate[];
  /** What to know of the day before one presses it. */
  says: string | null;
}

/** So many stand there at first. More would be a calendar, and nobody looks for a date half a year ahead first. */
const DAYS_AT_FIRST = 12;

const canBuy = ({ status, left }: SeriesDate) =>
  status === EVENT_STATUS.ON_SALE && left !== PLACES_LEFT.NONE;

export const daysToChoose = (dates: SeriesDate[], timeZone: string): DayToChoose[] =>
  [...Map.groupBy(dates, ({ startsAt }) => daysOf({ startsAt }, timeZone).first)].map(
    ([day, times]) => ({ day, times, says: saysOf(times, timeZone) }),
  );

const saysOf = (all: SeriesDate[], timeZone: string): string | null => {
  const times = all.filter(({ cancelled }) => !cancelled);
  if (times.length === 0) {
    return DAY_NOTE.CANCELLED;
  }
  const open = times.filter(canBuy);
  if (open.length === 0) {
    return times.some(({ left }) => left === PLACES_LEFT.NONE)
      ? DAY_NOTE.SOLD_OUT
      : DAY_NOTE.CLOSED;
  }
  const [first] = open;
  if (open.every(({ salesOpenAt }) => salesOpenAt !== null)) {
    const { day, month } = eventDate(first!.salesOpenAt!, timeZone);
    return `Opens ${day} ${month}`;
  }
  return open.every(({ left }) => left === PLACES_LEFT.FEW) ? 'Few left' : null;
};

/** Up to twelve days, or all of them for whoever has chosen one that is further on. */
export const daysToShow = (days: DayToChoose[], chosenId: string): DayToChoose[] => {
  const at = days.findIndex(({ times }) => times.some(({ id }) => id === chosenId));
  return at < DAYS_AT_FIRST ? days.slice(0, DAYS_AT_FIRST) : days;
};

export const wordsToChoose = (days: DayToChoose[]): string => {
  const weekdays = new Set(
    days.map(({ day }) =>
      new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(day)),
    ),
  );
  return days.length > 1 && weekdays.size === 1
    ? `Choose your ${[...weekdays].join('')}`
    : 'Choose your date';
};

/** Whoever wants the evening show wants it on the other day too. */
export const dateOn = ({ times }: DayToChoose, like: string, timeZone: string): SeriesDate => {
  const { time } = eventDate(like, timeZone);
  const open = times.filter(canBuy);
  return (
    open.find(({ startsAt }) => eventDate(startsAt, timeZone).time === time) ??
    open[0] ??
    times.find(({ cancelled }) => !cancelled) ??
    times[0]!
  );
};

/** Where the link of a series leads. Nobody is sent to a date that is gone while there is another. */
export const nextDate = (dates: SeriesDate[]): SeriesDate | undefined =>
  dates.find(canBuy) ?? dates.find(({ cancelled }) => !cancelled) ?? dates[0];
