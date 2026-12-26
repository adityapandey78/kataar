import { HOUR_MS } from '@kataar/shared';
import { SALES_END, TIMES_SHAPE } from '@/modules/shows/constants/form';
import {
  getDoorsMoment,
  getEndMoment,
  getLatestLastDay,
  getSalesEndChoice,
  getSalesEndMoment,
  getTypedStart,
} from '@/modules/shows/helpers/form-times';
import { TIME_PASSED, validateDates } from '@/modules/shows/helpers/series-form';
import type { Errors, TimesForm } from '@/modules/shows/types/helpers';

/** Doors at 23:00 for a start at 00:30 are those of the day before. Further apart, somebody mistyped. */
const MAX_HOURS_BETWEEN_DOORS_AND_START = 12;

export const validateTimes = (form: TimesForm, timezone: string, now: number): Errors => ({
  ...validateStart(form, timezone, now),
  ...(form.shape === TIMES_SHAPE.SEVERAL_DAYS
    ? validateLastDay(form)
    : validateEnd(form, timezone)),
  ...validateDoors(form, timezone),
});

const validateStart = (form: TimesForm, timezone: string, now: number): Errors => {
  if (form.shape === TIMES_SHAPE.SERIES) {
    return validateDates(form, timezone, now);
  }
  const errors: Errors = {};
  const start = getTypedStart(form, timezone);
  if (!form.date) {
    errors.date = 'Choose a date.';
  }
  if (!form.time) {
    errors.time = 'Choose a start time.';
  } else if (start !== null && start <= now) {
    errors.time = TIME_PASSED;
  }
  return errors;
};

const validateLastDay = ({ date, lastDay, endTime }: TimesForm): Errors => {
  const errors: Errors = {};
  if (!lastDay) {
    errors.lastDay = 'Choose the last day.';
  } else if (date && lastDay <= date) {
    errors.lastDay = 'The last day has to come after the first.';
  } else if (date && lastDay > getLatestLastDay(date)) {
    errors.lastDay = 'An event lasts a year at most.';
  }
  if (!endTime) {
    errors.endTime = 'Choose when it ends.';
  }
  return errors;
};

const validateEnd = (form: TimesForm, timezone: string): Errors => {
  const [start, end] = [getTypedStart(form, timezone), getEndMoment(form, timezone)];
  return start !== null && end !== null && end <= start
    ? { endTime: 'It ends before it starts. Check the time.' }
    : {};
};

const validateDoors = (form: TimesForm, timezone: string): Errors => {
  const [start, doors] = [getTypedStart(form, timezone), getDoorsMoment(form, timezone)];
  if (
    start === null ||
    doors === null ||
    start - doors <= MAX_HOURS_BETWEEN_DOORS_AND_START * HOUR_MS
  ) {
    return {};
  }
  return {
    doorsTime:
      form.doorsTime! > form.time!
        ? 'Doors have to open before the start.'
        : `Doors can open ${MAX_HOURS_BETWEEN_DOORS_AND_START} hours before the start at most.`,
  };
};

export const validateSalesEnd = (
  form: TimesForm,
  timezone: string,
  opening: number | null,
  now: number,
): Errors => {
  if (getSalesEndChoice(form) !== SALES_END.AT_SET_TIME) {
    return {};
  }
  const errors: Errors = {};
  if (!form.salesEndDate) {
    errors.salesEndDate = 'Choose the day sales end.';
  }
  if (!form.salesEndTime) {
    errors.salesEndTime = 'Choose the time sales end.';
  }
  const [salesEnd, end] = [getSalesEndMoment(form, timezone), getEndMoment(form, timezone)];
  if (salesEnd === null) {
    return errors;
  }
  if (salesEnd <= now) {
    errors.salesEndTime = TIME_PASSED;
  } else if (end !== null && salesEnd > end) {
    errors.salesEndTime = 'Sales have to end by the time the event ends.';
  } else if (opening !== null && salesEnd <= opening) {
    errors.salesEndTime = 'Sales have to end after they open.';
  }
  return errors;
};
