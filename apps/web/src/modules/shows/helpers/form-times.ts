import { daysOf, MAX_EVENT_DAYS, NIGHT_ENDS_HOUR } from '@kataar/shared';
import { addDays } from '@/common/helpers/calendar';
import { momentAt, wallClock } from '@/common/helpers/wall-clock';
import { SALES_END, type SalesEnd, TIMES_SHAPE } from '@/modules/shows/constants/form';
import {
  getSeriesDates,
  getSlotDay,
  getSlotMoment,
  NO_DATES,
} from '@/modules/shows/helpers/series-form';
import type { DateTimes, TimesForm } from '@/modules/shows/types/helpers';
import type { Setup } from '@/modules/shows/types/services';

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
export const USUAL_EVENT_HOURS = 3;
const NIGHT_ENDS_TIME = `${String(NIGHT_ENDS_HOUR).padStart(2, '0')}:00`;

/** So that its last night ends within what the API takes too. */
export const getLatestLastDay = (firstDay: string) => addDays(firstDay, MAX_EVENT_DAYS - 2);

/** The end of one date is filled in, because without one a buyer cannot plan the way home. Of several days nobody can guess it. */
export const getEndTime = ({ shape, time, endTime }: TimesForm): string | null => {
  if (endTime !== null || shape === TIMES_SHAPE.SEVERAL_DAYS || time === null) {
    return endTime;
  }
  const [hour = 0, minutes = ''] = time.split(':');
  const endHour = (Number(hour) + USUAL_EVENT_HOURS) % 24;
  return `${String(endHour).padStart(2, '0')}:${minutes}`;
};

export const getSalesEndChoice = ({ salesEnd, shape }: TimesForm): SalesEnd => {
  // One moment cannot be the end of sales for twelve dates
  const isImpossible = shape === TIMES_SHAPE.SERIES && salesEnd === SALES_END.AT_SET_TIME;
  if (salesEnd !== null && !isImpossible) {
    return salesEnd;
  }
  return shape === TIMES_SHAPE.SEVERAL_DAYS ? SALES_END.AT_END : SALES_END.AT_START;
};

/** From the first day and the first start time, though a series may begin with another date. */
export const getTypedStart = ({ date, time }: TimesForm, timezone: string): number | null =>
  date && time ? momentAt(date, time, timezone) : null;

/** Of the first date. Null until a date and a time are chosen. */
export const getStartMoment = (form: TimesForm, timezone: string): number | null => {
  if (form.shape !== TIMES_SHAPE.SERIES) {
    return getTypedStart(form, timezone);
  }
  const [first] = getSeriesDates(form);
  return first === undefined ? null : getSlotMoment(first, timezone);
};

export const getFirstDay = (form: TimesForm): string | null => {
  if (form.shape !== TIMES_SHAPE.SERIES) {
    return form.date;
  }
  const [first] = getSeriesDates(form);
  return first === undefined ? null : getSlotDay(first);
};

/** Until six in the morning an end belongs to the night of the day before. One date that starts that early has no night before it. */
export const getEndMoment = (form: TimesForm, timezone: string): number | null => {
  const hasSeveralDays = form.shape === TIMES_SHAPE.SEVERAL_DAYS;
  const day = hasSeveralDays ? form.lastDay : form.date;
  const endTime = getEndTime(form);
  if (!endTime || !day || !form.time) {
    return null;
  }
  const endsInNight = endTime < NIGHT_ENDS_TIME && (hasSeveralDays || form.time >= NIGHT_ENDS_TIME);
  return momentAt(endsInNight ? addDays(day, 1) : day, endTime, timezone);
};

/** Doors that open later than the start are those of the evening before. */
export const getDoorsMoment = (
  { date, time, doorsTime }: TimesForm,
  timezone: string,
): number | null => {
  if (!date || !time || !doorsTime) {
    return null;
  }
  return momentAt(doorsTime > time ? addDays(date, -1) : date, doorsTime, timezone);
};

/** Null when they end with the start, which the API takes for granted, and while the time is not chosen. */
export const getSalesEndMoment = (form: TimesForm, timezone: string): number | null => {
  switch (getSalesEndChoice(form)) {
    case SALES_END.AT_START:
      return null;
    case SALES_END.AT_END:
      return getEndMoment(form, timezone);
    case SALES_END.AT_SET_TIME:
      return form.salesEndDate && form.salesEndTime
        ? momentAt(form.salesEndDate, form.salesEndTime, timezone)
        : null;
  }
};

export const toIso = <Moment extends number | null>(moment: Moment) =>
  (moment === null ? null : new Date(moment).toISOString()) as Moment extends number
    ? string
    : null;

/** Only for a form without errors. */
export const toTimesBody = (form: TimesForm, timezone: string) => {
  const typedDate = toTypedDateBody(form, timezone);
  if (form.shape !== TIMES_SHAPE.SERIES) {
    return typedDate;
  }
  // What the form says of the end and the doors is said of the first start time. The others last as long.
  const [first, ...moreDates] = getSeriesDates(form).map((slot) =>
    copyDateTo(typedDate, getSlotMoment(slot, timezone)),
  );
  return { ...typedDate, ...first, moreDates };
};

const toTypedDateBody = (
  form: TimesForm,
  timezone: string,
): DateTimes & { endsAt: string; endIsGuess: boolean } => {
  const doors = getDoorsMoment(form, timezone);
  const salesEnd = getSalesEndMoment(form, timezone);
  return {
    startsAt: toIso(getTypedStart(form, timezone)!),
    endsAt: toIso(getEndMoment(form, timezone)!),
    // Of one evening we fill it in, and until somebody has looked at it the event's page goes on asking
    endIsGuess: form.endTime === null,
    ...(doors !== null && { doorsAt: toIso(doors) }),
    ...(salesEnd !== null && { salesEndAt: toIso(salesEnd) }),
  };
};

export const copyDateTo = (
  {
    startsAt,
    endsAt,
    doorsAt,
    salesEndAt,
  }: Pick<Setup, 'startsAt'> & Partial<Pick<Setup, 'endsAt' | 'doorsAt' | 'salesEndAt'>>,
  start: number,
): DateTimes => {
  const shift = (moment: string) => toIso(start + Date.parse(moment) - Date.parse(startsAt));
  return {
    startsAt: toIso(start),
    ...(endsAt && { endsAt: shift(endsAt) }),
    ...(doorsAt && { doorsAt: shift(doorsAt) }),
    ...(salesEndAt && { salesEndAt: shift(salesEndAt) }),
  };
};

export const toTimesForm = (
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
  const hasSeveralDays = last > first;
  const startForm: TimesForm = {
    ...NO_TIMES,
    ...wallClock(startsAt, timezone),
    shape: hasSeveralDays ? TIMES_SHAPE.SEVERAL_DAYS : TIMES_SHAPE.ONE_DATE,
    lastDay: hasSeveralDays ? last : null,
  };
  // Only our own guess moves with the start. One of an organizer's software may be another, and stands in the form as if it was typed
  const isOurGuess =
    endIsGuess && endsAt !== null && getEndMoment(startForm, timezone) === Date.parse(endsAt);
  const form: TimesForm = {
    ...startForm,
    endTime: isOurGuess ? null : endsAt && wallClock(endsAt, timezone).time,
    doorsTime: doorsAt && wallClock(doorsAt, timezone).time,
  };
  const salesEnd = findSalesEndChoice({ startsAt, endsAt, salesEndAt });
  if (salesEnd === SALES_END.AT_SET_TIME) {
    const { date, time } = wallClock(salesEndAt!, timezone);
    return { ...form, salesEnd, salesEndDate: date, salesEndTime: time };
  }
  const isUsual = salesEnd === getSalesEndChoice(form);
  return { ...form, salesEnd: isUsual ? null : salesEnd };
};

export const findSalesEndChoice = ({
  startsAt,
  endsAt,
  salesEndAt,
}: Pick<Setup, 'startsAt' | 'endsAt' | 'salesEndAt'>): SalesEnd => {
  if (salesEndAt === null || salesEndAt === startsAt) {
    return SALES_END.AT_START;
  }
  return salesEndAt === endsAt ? SALES_END.AT_END : SALES_END.AT_SET_TIME;
};
