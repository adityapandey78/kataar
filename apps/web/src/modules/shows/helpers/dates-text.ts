import { addDays, dayParts, weekdayName } from '@/common/helpers/calendar';
import { eventDate, formatList, plural } from '@/common/helpers/format';
import {
  getPatternDates,
  getPatternDays,
  getSeriesDates,
  getSlotDay,
  getSlotTime,
  getStartTimes,
  hasSeveralTimes,
} from '@/modules/shows/helpers/series-form';
import type { DatesForm, Slot } from '@/modules/shows/types/helpers';

/** Exceptions from the pattern are named one by one up to here, and counted above. */
const MAX_NAMED_EXCEPTIONS = 2;
/** The same for dates without a pattern. */
const MAX_NAMED_DATES = 12;
const DAYS_OF_WEEK = 7;
/** Any Monday, for the names of the weekdays. */
const SOME_MONDAY = '2024-01-01';

export const WEEKDAYS = Array.from({ length: DAYS_OF_WEEK }, (_, day) =>
  weekdayName(addDays(SOME_MONDAY, day)),
);

/** '19:30' as "7:30 pm", as everywhere else. */
export const formatClockTime = (time: string) =>
  eventDate(`${SOME_MONDAY}T${time}:00Z`, 'UTC').time;

const formatDayAndMonth = (day: string, withYear = false) => {
  const { date, month, year } = dayParts(day);
  return withYear ? `${date} ${month} ${year}` : `${date} ${month}`;
};

/** "12 dates: every Saturday, 6:00 am, from 2 January to 20 March." Null while there are none. */
export const datesText = (form: DatesForm): string | null => {
  const dates = getSeriesDates(form);
  if (dates.length === 0) {
    return null;
  }
  const withTime = hasSeveralTimes(form);
  const nameDate = (slot: Slot) => {
    const day = formatDayAndMonth(getSlotDay(slot));
    return withTime ? `${day}, ${formatClockTime(getSlotTime(slot))}` : day;
  };
  const hasPattern = form.weekdays.length > 0 && form.until !== null;
  const text = hasPattern
    ? `${patternText(form)}${exceptionsText(form, dates, nameDate)}`
    : dateListText(dates, nameDate);
  return `${plural(dates.length, 'date')}: ${text}.`;
};

const dateListText = (dates: Slot[], nameDate: (slot: Slot) => string): string =>
  dates.length > MAX_NAMED_DATES
    ? `from ${nameDate(dates[0]!)} to ${nameDate(dates.at(-1)!)}`
    : formatList(dates.map(nameDate));

/** "every Saturday, 6:00 am, from 2 January to 20 March" */
const patternText = (form: DatesForm): string => {
  const days = getPatternDays(form);
  const [firstDay = '', lastDay = ''] = [days[0], days.at(-1)];
  const withYear = firstDay.slice(0, 4) !== lastDay.slice(0, 4);
  const weekdays =
    form.weekdays.length === DAYS_OF_WEEK
      ? 'every day'
      : `every ${formatList(form.weekdays.toSorted().map((day) => WEEKDAYS[day]!))}`;
  const times = formatList(getStartTimes(form).map(formatClockTime));
  return `${weekdays}, ${times}, from ${formatDayAndMonth(firstDay, withYear)} to ${formatDayAndMonth(lastDay, withYear)}`;
};

/** ", but not on 9 January, and also on 3 other days" */
const exceptionsText = (
  form: DatesForm,
  dates: Slot[],
  nameDate: (slot: Slot) => string,
): string => {
  const patternDates = getPatternDates(form);
  const missing = patternDates.filter((slot) => !dates.includes(slot));
  const added = dates.filter((slot) => !patternDates.includes(slot));
  const missingText =
    missing.length > MAX_NAMED_EXCEPTIONS
      ? `${missing.length} of them`
      : formatList(missing.map(nameDate));
  const addedText =
    added.length > MAX_NAMED_EXCEPTIONS
      ? `${added.length} other days`
      : formatList(added.map(nameDate));
  return [
    missingText && `, but not on ${missingText}`,
    addedText && `, and also on ${addedText}`,
  ].join('');
};
