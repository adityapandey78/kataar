import { daysOf, MAX_EVENT_DAYS, NIGHT_ENDS_HOUR } from '@kataar/shared';
import { addDays } from '@/common/helpers/calendar';
import { momentAt, wallClock } from '@/common/helpers/wall-clock';
import {
  SALES_END,
  type SalesEnd,
  TIMES_SHAPE,
  type TimesShape,
} from '@/modules/shows/constants/form';
import {
  type DatesForm,
  datesErrors,
  datesOf,
  momentOf,
  NO_DATES,
  PASSED,
} from '@/modules/shows/helpers/series-form';
import type { Setup } from '@/modules/shows/services/shows-api';

/** Days as 'YYYY-MM-DD' and times as 'HH:MM', by the clock at the venue. What belongs to another shape is kept while this one is chosen. */
export interface TimesForm extends DatesForm {
  shape: TimesShape;
  /** Of several days on one ticket. */
  lastDay: string | null;
  /** Null: nobody has said. */
  endTime: string | null;
  doorsTime: string | null;
  /** Null: nobody has said. */
  salesEnd: SalesEnd | null;
  salesEndDate: string | null;
  salesEndTime: string | null;
}

export const NO_TIMES: TimesForm = {
  ...NO_DATES,
  shape: TIMES_SHAPE.ONE_DATE,
  lastDay: null,
  endTime: null,
  doorsTime: null,
  salesEnd: null,
  salesEndDate: null,
  salesEndTime: null,
};

/** Most evenings are over by then. */
export const USUAL_HOURS = 3;
const NIGHT_ENDS = `${String(NIGHT_ENDS_HOUR).padStart(2, '0')}:00`;
/** Doors at 23:00 for a start at 00:30 are those of the day before. Further apart, somebody mistyped. */
const DOORS_AHEAD_HOURS = 12;
/** So that its last night ends within what the API takes too. */
export const lastDayPossible = (first: string) => addDays(first, MAX_EVENT_DAYS - 2);

/** The end of one date is filled in, because without one a buyer cannot plan the way home. Of several days nobody can guess it. */
export const endTimeOf = ({ shape, time, endTime }: TimesForm): string | null => {
  if (endTime !== null || shape === TIMES_SHAPE.SEVERAL_DAYS || time === null) {
    return endTime;
  }
  const [hour = 0, minutes = ''] = time.split(':');
  return `${String((Number(hour) + USUAL_HOURS) % 24).padStart(2, '0')}:${minutes}`;
};

export const salesEndOf = ({ salesEnd, shape }: TimesForm): SalesEnd => {
  // One moment cannot be the end of sales for twelve dates
  if (salesEnd !== null && !(shape === TIMES_SHAPE.SERIES && salesEnd === SALES_END.AT_SET_TIME)) {
    return salesEnd;
  }
  return shape === TIMES_SHAPE.SEVERAL_DAYS ? SALES_END.AT_END : SALES_END.AT_START;
};

const chosenStart = ({ date, time }: TimesForm, timezone: string): number | null =>
  date && time ? momentAt(date, time, timezone) : null;

/** Of the first date. Null until a date and a time are chosen. */
export const startOf = (form: TimesForm, timezone: string): number | null => {
  if (form.shape !== TIMES_SHAPE.SERIES) {
    return chosenStart(form, timezone);
  }
  const [first] = datesOf(form);
  return first === undefined ? null : momentOf(first, timezone);
};

/** The day of the first date. */
export const firstDayOf = (form: TimesForm): string | null =>
  form.shape === TIMES_SHAPE.SERIES ? (datesOf(form)[0]?.slice(0, 10) ?? null) : form.date;

/** Until six in the morning an end belongs to the night of the day before. One date that starts that early has no night before it. */
export const endOf = (form: TimesForm, timezone: string): number | null => {
  const time = endTimeOf(form);
  const severalDays = form.shape === TIMES_SHAPE.SEVERAL_DAYS;
  const day = severalDays ? form.lastDay : form.date;
  if (!time || !day || !form.time) {
    return null;
  }
  const isNight = time < NIGHT_ENDS && (severalDays || form.time >= NIGHT_ENDS);
  return momentAt(isNight ? addDays(day, 1) : day, time, timezone);
};

const doorsOf = ({ date, time, doorsTime }: TimesForm, timezone: string): number | null => {
  if (!date || !time || !doorsTime) {
    return null;
  }
  return momentAt(doorsTime > time ? addDays(date, -1) : date, doorsTime, timezone);
};

/** Null when they end with the start, which the API takes for granted. */
export const salesEndMoment = (form: TimesForm, timezone: string): number | null => {
  switch (salesEndOf(form)) {
    case SALES_END.AT_START:
      return null;
    case SALES_END.AT_END:
      return endOf(form, timezone);
    case SALES_END.AT_SET_TIME:
      return form.salesEndDate && form.salesEndTime
        ? momentAt(form.salesEndDate, form.salesEndTime, timezone)
        : null;
  }
};

const startErrors = (form: TimesForm, timezone: string, now: number): Record<string, string> => {
  if (form.shape === TIMES_SHAPE.SERIES) {
    return datesErrors(form, timezone, now);
  }
  const errors: Record<string, string> = {};
  const start = chosenStart(form, timezone);
  if (!form.date) {
    errors.date = 'Choose a date.';
  }
  if (!form.time) {
    errors.time = 'Choose a start time.';
  } else if (start !== null && start <= now) {
    errors.time = PASSED;
  }
  return errors;
};

export const timeErrors = (
  form: TimesForm,
  timezone: string,
  now: number,
): Record<string, string> => {
  const errors = startErrors(form, timezone, now);
  const { shape, date, time, lastDay } = form;
  const [start, end, doors] = [
    chosenStart(form, timezone),
    endOf(form, timezone),
    doorsOf(form, timezone),
  ];
  if (shape === TIMES_SHAPE.SEVERAL_DAYS) {
    if (!lastDay) {
      errors.lastDay = 'Choose the last day.';
    } else if (date && lastDay <= date) {
      errors.lastDay = 'The last day has to come after the first.';
    } else if (date && lastDay > lastDayPossible(date)) {
      errors.lastDay = 'An event lasts a year at most.';
    }
    if (!form.endTime) {
      errors.endTime = 'Choose when it ends.';
    }
  } else if (start !== null && end !== null && end <= start) {
    errors.endTime = 'It ends before it starts. Check the time.';
  }
  if (start !== null && doors !== null && start - doors > DOORS_AHEAD_HOURS * 60 * 60 * 1000) {
    errors.doorsTime =
      form.doorsTime! > time!
        ? 'Doors have to open before the start.'
        : `Doors can open ${DOORS_AHEAD_HOURS} hours before the start at most.`;
  }
  return errors;
};

export const salesEndErrors = (
  form: TimesForm,
  timezone: string,
  opening: number | null,
  now: number,
): Record<string, string> => {
  const errors: Record<string, string> = {};
  if (salesEndOf(form) !== SALES_END.AT_SET_TIME) {
    return errors;
  }
  if (!form.salesEndDate) {
    errors.salesEndDate = 'Choose the day sales end.';
  }
  if (!form.salesEndTime) {
    errors.salesEndTime = 'Choose the time sales end.';
  }
  const [salesEnd, end] = [salesEndMoment(form, timezone), endOf(form, timezone)];
  if (salesEnd === null) {
    return errors;
  }
  if (salesEnd <= now) {
    errors.salesEndTime = PASSED;
  } else if (end !== null && salesEnd > end) {
    errors.salesEndTime = 'Sales have to end by the time the event ends.';
  } else if (opening !== null && salesEnd <= opening) {
    errors.salesEndTime = 'Sales have to end after they open.';
  }
  return errors;
};

const iso = (moment: number) => new Date(moment).toISOString();

export interface DateTimes {
  startsAt: string;
  endsAt?: string;
  doorsAt?: string;
  salesEndAt?: string;
}

/** Another date with the same length, doors and end of sales. */
export const dateLike = (
  {
    startsAt,
    endsAt,
    doorsAt,
    salesEndAt,
  }: Pick<Setup, 'startsAt'> & Partial<Pick<Setup, 'endsAt' | 'doorsAt' | 'salesEndAt'>>,
  start: number,
): DateTimes => {
  const later = (moment: string) => iso(start + Date.parse(moment) - Date.parse(startsAt));
  return {
    startsAt: iso(start),
    ...(endsAt && { endsAt: later(endsAt) }),
    ...(doorsAt && { doorsAt: later(doorsAt) }),
    ...(salesEndAt && { salesEndAt: later(salesEndAt) }),
  };
};

/** As the API takes them. Only for a form without errors. */
export const timesToSend = (form: TimesForm, timezone: string) => {
  const one = oneToSend(form, timezone);
  if (form.shape !== TIMES_SHAPE.SERIES) {
    return one;
  }
  // What the form says of the end and the doors is said of the first start time. The others last as long.
  const [first, ...moreDates] = datesOf(form).map((date) =>
    dateLike(one, momentOf(date, timezone)),
  );
  return { ...one, ...first, moreDates };
};

const oneToSend = (
  form: TimesForm,
  timezone: string,
): DateTimes & { endsAt: string; endIsGuess: boolean } => {
  const [doors, salesEnd] = [doorsOf(form, timezone), salesEndMoment(form, timezone)];
  return {
    startsAt: iso(chosenStart(form, timezone)!),
    endsAt: iso(endOf(form, timezone)!),
    // Of one evening we fill it in, and until somebody has looked at it the event's page goes on asking
    endIsGuess: form.endTime === null,
    ...(doors !== null && { doorsAt: iso(doors) }),
    ...(salesEnd !== null && { salesEndAt: iso(salesEnd) }),
  };
};

/** The other way round. */
export const timesFrom = (
  {
    startsAt,
    endsAt,
    endIsGuess,
    doorsAt,
    salesEndAt,
  }: Pick<Setup, 'startsAt' | 'endsAt' | 'endIsGuess' | 'doorsAt' | 'salesEndAt'>,
  timezone: string,
): TimesForm => {
  const { first, last } = daysOf({ startsAt, endsAt }, timezone);
  const shape: TimesShape = last > first ? TIMES_SHAPE.SEVERAL_DAYS : TIMES_SHAPE.ONE_DATE;
  const start = wallClock(startsAt, timezone);
  const known = {
    ...NO_TIMES,
    ...start,
    shape,
    lastDay: shape === TIMES_SHAPE.SEVERAL_DAYS ? last : null,
  };
  // Only our own guess moves with the start. One of an organizer's software may be another, and stands in the form as if it was typed
  const isOurGuess = endIsGuess && endsAt !== null && endOf(known, timezone) === Date.parse(endsAt);
  const form = {
    ...known,
    endTime: isOurGuess ? null : endsAt && wallClock(endsAt, timezone).time,
    doorsTime: doorsAt && wallClock(doorsAt, timezone).time,
  };
  const salesEnd = salesEndKind({ startsAt, endsAt, salesEndAt });
  if (salesEnd === SALES_END.AT_SET_TIME) {
    return {
      ...form,
      salesEnd,
      salesEndDate: wallClock(salesEndAt!, timezone).date,
      salesEndTime: wallClock(salesEndAt!, timezone).time,
    };
  }
  return { ...form, salesEnd: salesEnd === salesEndOf(form) ? null : salesEnd };
};

export const salesEndKind = ({
  startsAt,
  endsAt,
  salesEndAt,
}: Pick<Setup, 'startsAt' | 'endsAt' | 'salesEndAt'>): SalesEnd => {
  if (salesEndAt === null || salesEndAt === startsAt) {
    return SALES_END.AT_START;
  }
  return salesEndAt === endsAt ? SALES_END.AT_END : SALES_END.AT_SET_TIME;
};
