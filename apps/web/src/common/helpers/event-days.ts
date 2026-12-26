import { DAY_MS, daysOf, NIGHT_ENDS_HOUR } from '@kataar/shared';
import { addDays } from '@/common/helpers/calendar';
import { eventDate, formatDay, plural, formatCalendarDay } from '@/common/helpers/format';
import { isEventOver } from '@/common/helpers/show-state';
import { wallClock } from '@/common/helpers/wall-clock';
import type { EventPeriod, EventWithSeries } from '@/common/types/helpers';

/** About eleven months. From then on, the same date without its year could be the one that comes first. */
export const FAR_DAYS = 335;
const FAR_MS = FAR_DAYS * DAY_MS;
/** Whoever reads "Fri 1 Jan, 5:00 am" thinks of that morning, and before it of the night. */
const MORNING_HOUR = NIGHT_ENDS_HOUR - 1;

/** "Sat 2 Jan" from 'YYYY-MM-DD', or "Sat 2 Jan 2027". */
const dayText = (day: string, { withYear }: { withYear: boolean }) => {
  const date = formatCalendarDay(day);
  return withYear ? `${date} ${day.slice(0, 4)}` : date;
};

/** "Sat 2 to Sun 3 Jan": what both days share is said once. */
const daySpanText = (first: string, last: string, { withYear }: { withYear: boolean }): string => {
  const isSameMonth = first.slice(0, 7) === last.slice(0, 7);
  const isSameYear = first.slice(0, 4) === last.slice(0, 4);
  const lastText = dayText(last, { withYear });
  if (isSameMonth) {
    const [weekday, date] = dayText(first, { withYear: false }).split(' ');
    return `${weekday} ${date} to ${lastText}`;
  }
  return `${dayText(first, { withYear: withYear && !isSameYear })} to ${lastText}`;
};

const datesWithoutTime = (event: EventPeriod, timeZone: string, now: string | number): string => {
  const { first, last } = daysOf(event, timeZone);
  const moment = new Date(now).getTime();
  const start = Date.parse(event.startsAt);
  const isOver = isEventOver(event, moment);
  const isRunning = start <= moment && !isOver;
  const withYear = isOver || start > moment + FAR_MS;
  if (first === last) {
    return dayText(first, { withYear });
  }
  return isRunning
    ? `Until ${dayText(last, { withYear })}`
    : daySpanText(first, last, { withYear });
};

/** The words are in `docs/listing/content.md`, 5.1. */
export const eventDatesText = (
  event: EventPeriod,
  timeZone: string,
  now: string | number,
): string => {
  const { first, last } = daysOf(event, timeZone);
  const dates = datesWithoutTime(event, timeZone, now);
  return first === last ? `${dates}, ${eventDate(event.startsAt, timeZone).time}` : dates;
};

export const headlineDate = (
  event: EventPeriod,
  timeZone: string,
  now: string,
): { day: string; month: string; line: string } => {
  const { first, last } = daysOf(event, timeZone);
  const { weekday, day, month, time } = eventDate(event.startsAt, timeZone);
  if (first === last) {
    return { day, month, line: `${weekday}, ${time}` };
  }
  const hasStarted = Date.parse(event.startsAt) <= Date.parse(now);
  if (!hasStarted) {
    return { day, month, line: `to ${dayText(last, { withYear: false })}` };
  }
  const lastDate = eventDate(`${last}T00:00:00Z`, 'UTC');
  return { day: lastDate.day, month: lastDate.month, line: 'Last day' };
};

const timeOnDayText = (event: EventPeriod, timeZone: string): string => {
  const { first, last } = daysOf(event, timeZone);
  const { time } = eventDate(event.startsAt, timeZone);
  return first === last ? time : `${time}, to ${dayText(last, { withYear: false })}`;
};

export const countMoreDates = ({ series }: Pick<EventWithSeries, 'series'>): number =>
  series ? series.dates + series.times : 0;

/** " and 11 more dates" */
export const moreDatesText = ({ series }: Pick<EventWithSeries, 'series'>): string => {
  if (series === null) {
    return '';
  }
  if (series.dates > 0) {
    return ` and ${plural(series.dates, 'more date')}`;
  }
  return series.times > 0 ? ` and ${plural(series.times, 'more time')}` : '';
};

export const cardDatesText = (
  event: EventWithSeries,
  now: string | number,
  { omitDay = false, omitTime = false } = {},
): string => {
  const { timezone } = event.venue;
  const moreDates = moreDatesText(event);
  if (omitDay) {
    return timeOnDayText(event, timezone) + moreDates;
  }
  const hasOtherDates = event.series !== null && event.series.dates > 0;
  if (omitTime || hasOtherDates) {
    return datesWithoutTime(event, timezone, now) + moreDates;
  }
  return eventDatesText(event, timezone, now) + moreDates;
};

/** After "It was". */
export const formerDatesText = (event: EventPeriod, timeZone: string): string => {
  const { first, last } = daysOf(event, timeZone);
  return first === last
    ? `on ${dayText(first, { withYear: true })}`
    : `from ${daySpanText(first, last, { withYear: true })}`;
};

export const eventTimeLines = (
  { startsAt, endsAt, doorsAt }: EventPeriod & { doorsAt: string | null },
  timeZone: string,
): string[] => {
  const { first, last } = daysOf({ startsAt, endsAt }, timeZone);
  const day = (iso: string) => `${formatDay(iso, timeZone)} ${eventDate(iso, timeZone).year}`;
  const time = (iso: string) => eventDate(iso, timeZone).time;
  const doorsLine = doorsAt ? [`Doors open ${time(doorsAt)}`] : [];
  if (endsAt && first !== last) {
    return [
      `${day(startsAt)}, ${time(startsAt)}`,
      `to ${day(endsAt)}, ${time(endsAt)}`,
      ...doorsLine,
    ];
  }
  return [
    day(startsAt),
    endsAt ? `${time(startsAt)} to ${time(endsAt)}` : time(startsAt),
    ...doorsLine,
  ];
};

/** "The night from Thu 31 Dec to Fri 1 Jan". Many would come a day late for something at half past midnight. */
export const nightBeforeText = (startsAt: string, timeZone: string): string | null => {
  const { first } = daysOf({ startsAt }, timeZone);
  const hour = Number(wallClock(startsAt, timeZone).time.slice(0, 2));
  if (hour >= MORNING_HOUR) {
    return null;
  }
  const dayBefore = addDays(first, -1);
  return `The night from ${dayText(dayBefore, { withYear: false })} to ${dayText(first, { withYear: false })}`;
};
