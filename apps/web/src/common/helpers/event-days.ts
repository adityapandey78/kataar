import { daysOf, HOUR_CYCLE, NIGHT_ENDS_HOUR } from '@kataar/shared';
import { addDays } from '@/common/helpers/calendar';
import { eventDate, formatDay, plural } from '@/common/helpers/format';
import { isOver } from '@/common/helpers/show-state';

interface Times {
  startsAt: string;
  endsAt: string | null;
}

/** About eleven months. From then on, the same date without its year could be the one that comes first. */
export const FAR_DAYS = 335;
const FAR_MS = FAR_DAYS * 86_400_000;
/** Whoever reads "Fri 1 Jan, 5:00 am" thinks of that morning, and before it of the night. */
const MORNING_HOUR = NIGHT_ENDS_HOUR - 1;

/** From 'YYYY-MM-DD'. */
const inWords = (day: string, { year }: { year: boolean }) =>
  `${formatDay(`${day}T00:00:00Z`, 'UTC')}${year ? ` ${day.slice(0, 4)}` : ''}`;

/** One line for a card or a row: a day with its time, the first and the last of several, or how long it still runs. The words are in `docs/listing/content.md`, 5.1. */
export const eventDays = (event: Times, timeZone: string, now: string | number): string => {
  const { first, last } = daysOf(event, timeZone);
  return first === last
    ? `${daysAlone(event, timeZone, now)}, ${eventDate(event.startsAt, timeZone).time}`
    : daysAlone(event, timeZone, now);
};

const daysAlone = (event: Times, timeZone: string, now: string | number): string => {
  const { first, last } = daysOf(event, timeZone);
  const moment = new Date(now).getTime();
  const start = Date.parse(event.startsAt);
  const over = isOver(event, moment);
  const year = over || start > moment + FAR_MS;
  if (first === last) {
    return inWords(first, { year });
  }
  if (start <= moment && !over) {
    return `Until ${inWords(last, { year })}`;
  }
  return spanInWords(first, last, { year });
};

/** "Sat 2 to Sun 3 Jan": what both days share is said once. */
const spanInWords = (first: string, last: string, { year }: { year: boolean }): string => {
  const sameMonth = first.slice(0, 7) === last.slice(0, 7);
  const from = sameMonth
    ? inWords(first, { year: false }).split(' ').slice(0, 2).join(' ')
    : inWords(first, { year: year && first.slice(0, 4) !== last.slice(0, 4) });
  return `${from} to ${inWords(last, { year })}`;
};

/** For a page about one event: the day to come for, which is the first, or the last once it runs. */
export const largeDate = (
  event: Times,
  timeZone: string,
  now: string,
): { day: string; month: string; line: string } => {
  const { first, last } = daysOf(event, timeZone);
  const { weekday, day, month, time } = eventDate(event.startsAt, timeZone);
  if (first === last) {
    return { day, month, line: `${weekday}, ${time}` };
  }
  if (Date.parse(event.startsAt) > Date.parse(now)) {
    return { day, month, line: `to ${inWords(last, { year: false })}` };
  }
  const until = eventDate(`${last}T00:00:00Z`, 'UTC');
  return { day: until.day, month: until.month, line: 'Last day' };
};

/** Where the day it begins on stands beside it. */
export const timeOnDay = (event: Times, timeZone: string): string => {
  const { first, last } = daysOf(event, timeZone);
  const { time } = eventDate(event.startsAt, timeZone);
  return first === last ? time : `${time}, to ${inWords(last, { year: false })}`;
};

type Listed = Times & {
  venue: { timezone: string };
  series: { dates: number; times: number } | null;
};

/** " and 11 more dates", after when the one is that stands there. */
export const moreDates = ({ series }: Pick<Listed, 'series'>): string => {
  if (series === null) {
    return '';
  }
  if (series.dates > 0) {
    return ` and ${plural(series.dates, 'more date')}`;
  }
  return series.times > 0 ? ` and ${plural(series.times, 'more time')}` : '';
};

/** For a card, which stands for all dates of a series. How many more there are is said, and their times are on the event's page. `dayIsSaid`, `timeIsSaid`: the day it begins on, or its time, stands beside it. */
export const cardDays = (
  event: Listed,
  now: string | number,
  { dayIsSaid = false, timeIsSaid = false } = {},
): string => {
  const { series, venue } = event;
  const dates = series?.dates ?? 0;
  const more = moreDates(event);
  if (dayIsSaid) {
    return `${timeOnDay(event, venue.timezone)}${more}`;
  }
  return `${dates > 0 || timeIsSaid ? daysAlone(event, venue.timezone, now) : eventDays(event, venue.timezone, now)}${more}`;
};

/** After "It was". */
export const wasWhen = (event: Times, timeZone: string): string => {
  const { first, last } = daysOf(event, timeZone);
  return first === last
    ? `on ${inWords(first, { year: true })}`
    : `from ${spanInWords(first, last, { year: true })}`;
};

/** The same with every time there is, line by line: for the event's page and its tickets. */
export const whenLines = (
  { startsAt, endsAt, doorsAt }: Times & { doorsAt: string | null },
  timeZone: string,
): string[] => {
  const { first, last } = daysOf({ startsAt, endsAt }, timeZone);
  const day = (iso: string) => `${formatDay(iso, timeZone)} ${eventDate(iso, timeZone).year}`;
  const time = (iso: string) => eventDate(iso, timeZone).time;
  const doors = doorsAt ? [`Doors open ${time(doorsAt)}`] : [];
  if (endsAt && first !== last) {
    return [`${day(startsAt)}, ${time(startsAt)}`, `to ${day(endsAt)}, ${time(endsAt)}`, ...doors];
  }
  return [
    day(startsAt),
    endsAt ? `${time(startsAt)} to ${time(endsAt)}` : time(startsAt),
    ...doors,
  ];
};

/** Many would come a day late for something at half past midnight. */
export const nightOf = (startsAt: string, timeZone: string): string | null => {
  const { first } = daysOf({ startsAt }, timeZone);
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      hourCycle: HOUR_CYCLE.TWENTY_FOUR_HOURS,
    }).format(new Date(startsAt)),
  );
  return hour < MORNING_HOUR
    ? `The night from ${inWords(addDays(first, -1), { year: false })} to ${inWords(first, { year: false })}`
    : null;
};
