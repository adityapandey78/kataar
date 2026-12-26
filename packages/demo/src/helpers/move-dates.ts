import { DAY_MS, indiaDay } from '@kataar/shared';

const WEEK_MS = 7 * DAY_MS;
const MOMENT = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/;
const DAY = /^\d{4}-\d\d-\d\d$/;
/** When something takes place, also when that is over. */
const OF_SCHEDULE = new Set([
  'startsAt',
  'endsAt',
  'doorsAt',
  'salesOpenAt',
  'salesEndAt',
  'nextTicketsAt',
  'opensAt',
]);

export const weeksSince = (recordedAt: Date, now: Date): number =>
  Math.max(0, Math.floor((now.getTime() - recordedAt.getTime()) / WEEK_MS));

/**
 * What is still to come moves by whole weeks, so that a Saturday stays a Saturday. What had happened moves with the clock, so
 * that an order of five minutes ago is always one.
 */
export const moveDates = <T>(value: T, recordedAt: Date, now: Date): T => {
  const weeksMs = weeksSince(recordedAt, now) * WEEK_MS;
  const sinceMs = Math.max(0, now.getTime() - recordedAt.getTime());
  const recordedDay = indiaDay(recordedAt);
  const daysMs = Date.parse(indiaDay(now)) - Date.parse(recordedDay);

  const moveText = (key: string, text: string): string => {
    if (MOMENT.test(text)) {
      const at = Date.parse(text);
      const isToCome = OF_SCHEDULE.has(key) || at > recordedAt.getTime();
      return new Date(at + (isToCome ? weeksMs : sinceMs)).toISOString();
    }
    if (DAY.test(text)) {
      const byMs = text > recordedDay ? weeksMs : daysMs;
      return new Date(Date.parse(text) + byMs).toISOString().slice(0, 10);
    }
    return text;
  };
  return JSON.parse(JSON.stringify(value), (key, inner: unknown) =>
    typeof inner === 'string' ? moveText(key, inner) : inner,
  ) as T;
};
