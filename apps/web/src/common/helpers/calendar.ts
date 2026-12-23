// Days are plain 'YYYY-MM-DD' text, so no timezone can move one. They sort and compare as text.

const DAY_MS = 86_400_000;
const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);
const toDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Today where the events are, whatever the device says. */
export function todayIn(timeZone = 'Asia/Kolkata', now = Date.now()): string {
  // The Swedish way of writing a date is the ISO way
  return new Intl.DateTimeFormat('sv-SE', { timeZone }).format(now);
}

export const addDays = (day: string, count: number): string => toDay(utc(day) + count * DAY_MS);

/** The same day in another month, or that month's last day when it is shorter. */
export function addMonths(day: string, count: number): string {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  const lastOfMonth = new Date(Date.UTC(year, month + count, 0)).getUTCDate();
  return toDay(Date.UTC(year, month - 1 + count, Math.min(date, lastOfMonth)));
}

/** 0 for Monday to 6 for Sunday. */
export const weekday = (day: string): number => (new Date(utc(day)).getUTCDay() + 6) % 7;

/** The weeks of a day's month from Monday, with null where another month's days would stand. */
export function weeksOf(day: string): (string | null)[][] {
  const first = `${day.slice(0, 7)}-01`;
  const length = (utc(addMonths(first, 1)) - utc(first)) / DAY_MS;
  const lead = weekday(first);
  return Array.from({ length: Math.ceil((lead + length) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_day, i) => {
      const date = week * 7 + i - lead;
      return date >= 0 && date < length ? addDays(first, date) : null;
    }),
  );
}

/** Whole days, both included. */
export interface DayRange {
  from: string;
  to: string;
}

/** From an address, which may say anything. */
export const readRange = (from: string | null, to: string | null): DayRange | null => (isDay(from) && isDay(to) && from <= to ? { from, to } : null);

/** 31 February has the right shape, but comes back as another day. The years at both ends of the calendar have no day before or after. */
function isDay(text: string | null): text is string {
  if (!text || !/^\d{4}-\d\d-\d\d$/.test(text)) return false;
  if (text < '2000' || text >= '2100') return false;
  return !Number.isNaN(utc(text)) && addDays(text, 0) === text;
}

/** How many days a range has. */
export const daysIn = ({ from, to }: DayRange): number => (utc(to) - utc(from)) / DAY_MS + 1;

export interface Limits {
  min?: string;
  max?: string;
}

export const isWithin = (day: string, { min, max }: Limits): boolean => (!min || day >= min) && (!max || day <= max);

export function clampDay(day: string, { min, max }: Limits): string {
  if (min && day < min) return min;
  return max && day > max ? max : day;
}

/** Where a key leads in the calendar, or null when the key does not move. */
export function dayAfterKey(key: string, shift: boolean, day: string): string | null {
  switch (key) {
    case 'ArrowLeft':
      return addDays(day, -1);
    case 'ArrowRight':
      return addDays(day, 1);
    case 'ArrowUp':
      return addDays(day, -7);
    case 'ArrowDown':
      return addDays(day, 7);
    case 'Home':
      return addDays(day, -weekday(day));
    case 'End':
      return addDays(day, 6 - weekday(day));
    case 'PageUp':
      return addMonths(day, shift ? -12 : -1);
    case 'PageDown':
      return addMonths(day, shift ? 12 : 1);
    default:
      return null;
  }
}

const words = (day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(utc(day));

/** "January 2027" */
export const monthInWords = (day: string) => words(day, { month: 'long', year: 'numeric' });

/** "Sat 10 January 2027" */
export const dayInWords = (day: string) => `${words(day, { weekday: 'short' })} ${words(day, { day: 'numeric', month: 'long', year: 'numeric' })}`;

const short = (day: string) => `${Number(day.slice(8))} ${words(day, { month: 'short' }).slice(0, 3)}`;

/** "10 Jan to 12 Jan", or one day alone. */
export function rangeInWords({ from, to }: DayRange): string {
  return from === to ? short(from) : `${short(from)} to ${short(to)}`;
}
