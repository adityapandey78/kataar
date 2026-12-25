import { daysOf, MAX_EVENT_DAYS, NIGHT_ENDS_HOUR } from '@kataar/shared';
import { addDays } from '@/common/helpers/calendar';
import { momentAt, wallClock } from '@/modules/shows/helpers/venue-time';
import type { Setup } from '@/modules/shows/services/shows-api';

export type SalesEnd = 'start' | 'end' | 'set';

/** Days as 'YYYY-MM-DD' and times as 'HH:MM', by the clock at the venue. */
export interface TimesForm {
  /** On one ticket. */
  severalDays: boolean;
  /** The first of several. */
  date: string | null;
  time: string | null;
  /** Kept while it is one date. */
  lastDay: string | null;
  /** Null: nobody has said. */
  endTime: string | null;
  doorsTime: string | null;
  /** Null: nobody has said. */
  salesEnd: SalesEnd | null;
  salesEndDate: string | null;
  salesEndTime: string | null;
}

export const NO_TIMES: TimesForm = { severalDays: false, date: null, time: null, lastDay: null, endTime: null, doorsTime: null, salesEnd: null, salesEndDate: null, salesEndTime: null };

export const PASSED = 'That time has passed. Choose a later one.';
/** Most evenings are over by then. */
export const USUAL_HOURS = 3;
const NIGHT_ENDS = `${String(NIGHT_ENDS_HOUR).padStart(2, '0')}:00`;
/** Doors at 23:00 for a start at 00:30 are those of the day before. Further apart, somebody mistyped. */
const DOORS_AHEAD_HOURS = 12;
/** So that its last night ends within what the API takes too. */
export const lastDayPossible = (first: string) => addDays(first, MAX_EVENT_DAYS - 2);

/** The end of one date is filled in, because without one a buyer cannot plan the way home. Of several days nobody can guess it. */
export function endTimeOf({ severalDays, time, endTime }: TimesForm): string | null {
  if (endTime !== null || severalDays || time === null) return endTime;
  const [hour = 0, minutes = ''] = time.split(':');
  return `${String((Number(hour) + USUAL_HOURS) % 24).padStart(2, '0')}:${minutes}`;
}

export const salesEndOf = ({ salesEnd, severalDays }: TimesForm): SalesEnd => salesEnd ?? (severalDays ? 'end' : 'start');

/** Null until a date and a time are chosen. */
export const startOf = ({ date, time }: TimesForm, timezone: string): number | null => (date && time ? momentAt(date, time, timezone) : null);

/** Until six in the morning an end belongs to the night of the day before. One date that starts that early has no night before it. */
export function endOf(form: TimesForm, timezone: string): number | null {
  const time = endTimeOf(form);
  const day = form.severalDays ? form.lastDay : form.date;
  if (!time || !day || !form.time) return null;
  const isNight = time < NIGHT_ENDS && (form.severalDays || form.time >= NIGHT_ENDS);
  return momentAt(isNight ? addDays(day, 1) : day, time, timezone);
}

function doorsOf({ date, time, doorsTime }: TimesForm, timezone: string): number | null {
  if (!date || !time || !doorsTime) return null;
  return momentAt(doorsTime > time ? addDays(date, -1) : date, doorsTime, timezone);
}

/** Null when they end with the start, which the API takes for granted. */
export function salesEndMoment(form: TimesForm, timezone: string): number | null {
  switch (salesEndOf(form)) {
    case 'start':
      return null;
    case 'end':
      return endOf(form, timezone);
    case 'set':
      return form.salesEndDate && form.salesEndTime ? momentAt(form.salesEndDate, form.salesEndTime, timezone) : null;
  }
}

export function timeErrors(form: TimesForm, timezone: string, now: number): Record<string, string> {
  const errors: Record<string, string> = {};
  const { severalDays, date, time, lastDay } = form;
  const [start, end, doors] = [startOf(form, timezone), endOf(form, timezone), doorsOf(form, timezone)];
  if (!date) errors.date = 'Choose a date.';
  if (!time) errors.time = 'Choose a start time.';
  else if (start !== null && start <= now) errors.time = PASSED;
  if (severalDays) {
    if (!lastDay) errors.lastDay = 'Choose the last day.';
    else if (date && lastDay <= date) errors.lastDay = 'The last day has to come after the first.';
    else if (date && lastDay > lastDayPossible(date)) errors.lastDay = 'An event lasts a year at most.';
    if (!form.endTime) errors.endTime = 'Choose when it ends.';
  } else if (start !== null && end !== null && end <= start) {
    errors.endTime = 'It ends before it starts. Check the time.';
  }
  if (start !== null && doors !== null && start - doors > DOORS_AHEAD_HOURS * 60 * 60 * 1000) {
    errors.doorsTime = form.doorsTime! > time! ? 'Doors have to open before the start.' : `Doors can open ${DOORS_AHEAD_HOURS} hours before the start at most.`;
  }
  return errors;
}

export function salesEndErrors(form: TimesForm, timezone: string, opening: number | null, now: number): Record<string, string> {
  const errors: Record<string, string> = {};
  if (salesEndOf(form) !== 'set') return errors;
  if (!form.salesEndDate) errors.salesEndDate = 'Choose the day sales end.';
  if (!form.salesEndTime) errors.salesEndTime = 'Choose the time sales end.';
  const [salesEnd, end] = [salesEndMoment(form, timezone), endOf(form, timezone)];
  if (salesEnd === null) return errors;
  if (salesEnd <= now) errors.salesEndTime = PASSED;
  else if (end !== null && salesEnd > end) errors.salesEndTime = 'Sales have to end by the time the event ends.';
  else if (opening !== null && salesEnd <= opening) errors.salesEndTime = 'Sales have to end after they open.';
  return errors;
}

const iso = (moment: number) => new Date(moment).toISOString();

/** As the API takes them. Only for a form without errors. */
export function timesToSend(form: TimesForm, timezone: string) {
  const [doors, salesEnd] = [doorsOf(form, timezone), salesEndMoment(form, timezone)];
  return {
    startsAt: iso(startOf(form, timezone)!),
    endsAt: iso(endOf(form, timezone)!),
    // Of one evening we fill it in, and until somebody has looked at it the event's page goes on asking
    endIsGuess: form.endTime === null,
    ...(doors !== null && { doorsAt: iso(doors) }),
    ...(salesEnd !== null && { salesEndAt: iso(salesEnd) }),
  };
}

/** The other way round. */
export function timesFrom({ startsAt, endsAt, endIsGuess, doorsAt, salesEndAt }: Pick<Setup, 'startsAt' | 'endsAt' | 'endIsGuess' | 'doorsAt' | 'salesEndAt'>, timezone: string): TimesForm {
  const { first, last } = daysOf({ startsAt, endsAt }, timezone);
  const severalDays = last > first;
  const start = wallClock(startsAt, timezone);
  const known = { ...NO_TIMES, ...start, severalDays, lastDay: severalDays ? last : null };
  // Only our own guess moves with the start. One of an organizer's software may be another, and stands in the form as if it was typed
  const isOurGuess = endIsGuess && endsAt !== null && endOf(known, timezone) === Date.parse(endsAt);
  const form = { ...known, endTime: isOurGuess ? null : endsAt && wallClock(endsAt, timezone).time, doorsTime: doorsAt && wallClock(doorsAt, timezone).time };
  const salesEnd = salesEndKind({ startsAt, endsAt, salesEndAt });
  if (salesEnd === 'set') return { ...form, salesEnd, salesEndDate: wallClock(salesEndAt!, timezone).date, salesEndTime: wallClock(salesEndAt!, timezone).time };
  return { ...form, salesEnd: salesEnd === salesEndOf(form) ? null : salesEnd };
}

export function salesEndKind({ startsAt, endsAt, salesEndAt }: Pick<Setup, 'startsAt' | 'endsAt' | 'salesEndAt'>): SalesEnd {
  if (salesEndAt === null || salesEndAt === startsAt) return 'start';
  return salesEndAt === endsAt ? 'end' : 'set';
}
