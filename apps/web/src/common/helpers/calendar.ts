// Days are plain 'YYYY-MM-DD' text, so no timezone can move one. They sort and compare as text.

const DAY_MS = 86_400_000;
const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);
const toDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Today where the events are, whatever the device says. */
export const todayIn = (timeZone = 'Asia/Kolkata', now = Date.now()): string => {
  // The Swedish way of writing a date is the ISO way
  return new Intl.DateTimeFormat('sv-SE', { timeZone }).format(now);
};

export const addDays = (day: string, count: number): string => toDay(utc(day) + count * DAY_MS);

/** The same day in another month, or that month's last day when it is shorter. */
export const addMonths = (day: string, count: number): string => {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  const lastOfMonth = new Date(Date.UTC(year, month + count, 0)).getUTCDate();
  return toDay(Date.UTC(year, month - 1 + count, Math.min(date, lastOfMonth)));
};

/** 0 for Monday to 6 for Sunday. */
export const weekday = (day: string): number => (new Date(utc(day)).getUTCDay() + 6) % 7;

/** Whole days, both included. */
export interface DayRange {
  from: string;
  to: string;
}

/** From an address, which may say anything. */
export const readRange = (from: string | null, to: string | null): DayRange | null =>
  isDay(from) && isDay(to) && from <= to ? { from, to } : null;

/** 31 February has the right shape, but comes back as another day. The years at both ends of the calendar have no day before or after. */
const isDay = (text: string | null): text is string => {
  if (!text || !/^\d{4}-\d\d-\d\d$/.test(text)) {
    return false;
  }
  if (text < '2000' || text >= '2100') {
    return false;
  }
  return !Number.isNaN(utc(text)) && addDays(text, 0) === text;
};

/** How many days a range has. */
export const daysIn = ({ from, to }: DayRange): number => (utc(to) - utc(from)) / DAY_MS + 1;

export interface Limits {
  min?: string;
  max?: string;
}

export const clampDay = (day: string, { min, max }: Limits): string => {
  if (min && day < min) {
    return min;
  }
  return max && day > max ? max : day;
};

const words = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(utc(day));

/** "Saturday" */
export const weekdayName = (day: string) => words(day, { weekday: 'long' });

/** "10", "Saturday", "January", "2027" */
export const dayParts = (day: string) => ({
  date: String(Number(day.slice(8))),
  weekday: weekdayName(day),
  month: words(day, { month: 'long' }),
  year: day.slice(0, 4),
});

/** "Sat 10 January 2027" */
export const dayInWords = (day: string) =>
  `${words(day, { weekday: 'short' })} ${words(day, { day: 'numeric', month: 'long', year: 'numeric' })}`;

const short = (day: string) =>
  `${Number(day.slice(8))} ${words(day, { month: 'short' }).slice(0, 3)}`;

/** "10 Jan to 12 Jan", or one day alone. */
export const rangeInWords = ({ from, to }: DayRange): string => {
  return from === to ? short(from) : `${short(from)} to ${short(to)}`;
};
