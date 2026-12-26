import { MAX_SERIES_DATES } from '@kataar/shared';
import { addDays, weekday } from '@/common/helpers/calendar';
import { momentAt } from '@/common/helpers/wall-clock';
import { hasNoErrors } from '@/modules/shows/helpers/field-errors';
import type { DatesForm, Errors, Slot } from '@/modules/shows/types/helpers';

export const NO_DATES: DatesForm = {
  date: null,
  time: null,
  moreTimes: [],
  weekdays: [],
  until: null,
  removedDates: [],
  addedDates: [],
};

export const TIME_PASSED = 'That time has passed. Choose a later one.';

export const toSlot = (day: string, time: string): Slot => `${day} ${time}`;
export const getSlotDay = (slot: Slot) => slot.slice(0, 10);
export const getSlotTime = (slot: Slot) => slot.slice(11);
export const getSlotMoment = (slot: Slot, timezone: string): number =>
  momentAt(getSlotDay(slot), getSlotTime(slot), timezone);

export const getStartTimes = ({ time, moreTimes }: DatesForm): string[] =>
  [...new Set([time, ...moreTimes])].filter((startTime) => startTime !== null).toSorted();

export const getPatternDays = ({ date, until, weekdays }: DatesForm): string[] => {
  if (!date) {
    return [];
  }
  if (weekdays.length === 0) {
    return [date];
  }
  if (until === null) {
    return [];
  }
  const days: string[] = [];
  for (let day = date; day <= until; day = addDays(day, 1)) {
    if (weekdays.includes(weekday(day))) {
      days.push(day);
    }
  }
  return days;
};

export const getPatternDates = (form: DatesForm): Slot[] =>
  getPatternDays(form).flatMap((day) => getStartTimes(form).map((time) => toSlot(day, time)));

export const getSeriesDates = (form: DatesForm): Slot[] => {
  const keptDates = getPatternDates(form).filter((slot) => !form.removedDates.includes(slot));
  return [...new Set([...keptDates, ...form.addedDates])].toSorted();
};

export const hasSeveralTimes = (form: DatesForm) =>
  new Set(getSeriesDates(form).map(getSlotTime)).size > 1;

export const removeDate = ({ removedDates, addedDates }: DatesForm, slot: Slot) => ({
  removedDates: [...removedDates, slot],
  addedDates: addedDates.filter((added) => added !== slot),
});

/** Also takes a date back in that was removed. */
export const addDate = (form: DatesForm, slot: Slot) => ({
  removedDates: form.removedDates.filter((removed) => removed !== slot),
  addedDates: getPatternDates(form).includes(slot) ? form.addedDates : [...form.addedDates, slot],
});

/** `index` 0 is the first start time. Dates that were removed or added at the old time go along, or they would be back at the new one. */
export const changeStartTime = (
  { time, moreTimes, removedDates, addedDates }: DatesForm,
  index: number,
  newTime: string,
) => {
  const oldTime = index === 0 ? time : moreTimes[index - 1];
  const moveSlot = (slot: Slot) =>
    getSlotTime(slot) === oldTime ? toSlot(getSlotDay(slot), newTime) : slot;
  const times = index === 0 ? { time: newTime } : { moreTimes: moreTimes.with(index - 1, newTime) };
  return {
    ...times,
    removedDates: removedDates.map(moveSlot),
    addedDates: addedDates.map(moveSlot),
  };
};

/** `index` as in `changeStartTime`. The first start time cannot be removed. */
export const removeStartTime = ({ moreTimes }: DatesForm, index: number) => ({
  moreTimes: moreTimes.toSpliced(index - 1, 1),
});

/** Until somebody chooses the days of the week, it is that of the first day. */
export const changeFirstDay = ({ date, weekdays }: DatesForm, firstDay: string) => {
  const isWeekdayOfFirstDay =
    weekdays.length === 1 && date !== null && weekdays[0] === weekday(date);
  const hasChosenWeekdays = weekdays.length > 0 && !isWeekdayOfFirstDay;
  return { date: firstDay, weekdays: hasChosenWeekdays ? weekdays : [weekday(firstDay)] };
};

/** `minDates` is 1 when dates are added to an event that has some. */
export const validateDates = (
  form: DatesForm,
  timezone: string,
  now: number,
  minDates = 2,
): Errors => {
  const errors = validateDateFields(form);
  // The dates cannot be counted while a field is wrong
  return hasNoErrors(errors) ? validateDateList(form, timezone, now, minDates) : errors;
};

const validateDateFields = ({
  date,
  time,
  moreTimes,
  weekdays,
  until,
  addedDates,
}: DatesForm): Errors => {
  const errors: Errors = {};
  if (!date) {
    errors.date = 'Choose the first date.';
  }
  if (!time) {
    errors.time = 'Choose a start time.';
  }
  moreTimes.forEach((startTime, index) => {
    const timesBefore = [time, ...moreTimes.slice(0, index)];
    if (startTime === null) {
      errors[`time:${index + 1}`] = 'Choose a start time, or take it out.';
    } else if (timesBefore.includes(startTime)) {
      errors[`time:${index + 1}`] = 'That start time is there already.';
    }
  });
  if (weekdays.length === 0 && addedDates.length === 0) {
    errors.weekdays = 'Choose at least one day of the week.';
  }
  if (weekdays.length > 0 && !until) {
    errors.until = 'Choose the last date.';
  }
  if (weekdays.length > 0 && date && until && until < date) {
    errors.until = 'The last date has to come after the first.';
  }
  return errors;
};

const validateDateList = (
  form: DatesForm,
  timezone: string,
  now: number,
  minDates: number,
): Errors => {
  const errors: Errors = {};
  const dates = getSeriesDates(form);
  const [first] = dates;
  if (first !== undefined && getSlotMoment(first, timezone) <= now) {
    errors.time = TIME_PASSED;
  }
  if (dates.length === 0 && minDates === 1) {
    errors.dates = 'No date fits. Choose another day of the week, or a later last date.';
  } else if (dates.length < minDates) {
    errors.dates = 'A series needs at least 2 dates. For one, choose "One date" above.';
  } else if (dates.length > MAX_SERIES_DATES) {
    errors.dates = `That is ${dates.length} dates. A series holds ${MAX_SERIES_DATES}. Choose an earlier last date, and add more later.`;
  }
  return errors;
};
