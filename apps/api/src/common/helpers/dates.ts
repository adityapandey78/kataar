import { addMilliseconds } from 'date-fns';

/** Two missing dates are the same too. */
export const isSameMoment = (one?: Date | null, other?: Date | null): boolean =>
  one?.getTime() === other?.getTime();

export const shiftDate = (date: Date | null, byMs: number): Date | null =>
  date && addMilliseconds(date, byMs);

/** "15 January". Which of the dates of a series is meant. */
export const dayAndMonth = ({ startsAt, timezone }: { startsAt: Date; timezone: string }): string =>
  new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', timeZone: timezone }).format(
    startsAt,
  );
