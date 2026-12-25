import { addMilliseconds } from 'date-fns';

/** Two missing dates are the same too. */
export const isSameMoment = (one?: Date | null, other?: Date | null): boolean =>
  one?.getTime() === other?.getTime();

export const shiftDate = (date: Date | null, byMs: number): Date | null =>
  date && addMilliseconds(date, byMs);
