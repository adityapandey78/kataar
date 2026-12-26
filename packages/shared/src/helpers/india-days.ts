import { DAY_MS, HOUR_MS } from '../constants/durations.ts';
// India has one timezone and no summer time. A day is plain 'YYYY-MM-DD' text.

export const indiaDay = (at: Date | string | number): string =>
  new Date(new Date(at).getTime() + 5.5 * HOUR_MS).toISOString().slice(0, 10);

export const startOfIndiaDay = (day: string, later = 0): Date =>
  new Date(Date.parse(`${day}T00:00:00+05:30`) + later * DAY_MS);

/** Saturday and Sunday of this week, or on a Sunday what is left of them. */
export const weekendOf = (today: string): string[] => {
  const untilSunday = (7 - new Date(`${today}T00:00:00Z`).getUTCDay()) % 7;
  const at = (days: number) =>
    new Date(Date.parse(`${today}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
  return untilSunday === 0 ? [today] : [at(untilSunday - 1), at(untilSunday)];
};

export const nextWeekendOf = (today: string): string[] =>
  weekendOf(indiaDay(startOfIndiaDay(weekendOf(today).at(-1)!, 1)));
