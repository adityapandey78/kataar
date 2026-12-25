import { MAX_SERIES_DATES } from '@kataar/shared';
import { addDays, dayParts, weekday, weekdayName } from '@/common/helpers/calendar';
import { eventDate, plural } from '@/common/helpers/format';
import { momentAt } from '@/common/helpers/wall-clock';

/** One date of a series with its start, by the clock at the venue: '2027-01-02 06:00'. They sort as text. */
type Slot = string;

/** Days as 'YYYY-MM-DD' and times as 'HH:MM'. */
export interface DatesForm {
  /** The first day. */
  date: string | null;
  time: string | null;
  /** More starts on each day. Null while one is not chosen. */
  moreTimes: (string | null)[];
  /** 0 for Monday to 6 for Sunday. None: only the first day and what is in `extra`. */
  weekdays: number[];
  /** The last day. */
  until: string | null;
  /** Dates of the pattern that were taken out. */
  without: Slot[];
  /** Dates beside the pattern. */
  extra: Slot[];
}

export const NO_DATES: DatesForm = {
  date: null,
  time: null,
  moreTimes: [],
  weekdays: [],
  until: null,
  without: [],
  extra: [],
};

export const PASSED = 'That time has passed. Choose a later one.';
/** Named one by one up to here, and counted above. */
const MOST_NAMED = 2;
const DAYS_OF_WEEK = 7;
/** A Monday, for the names of the weekdays. */
const SOME_MONDAY = '2024-01-01';
export const WEEKDAYS = Array.from({ length: DAYS_OF_WEEK }, (_, day) =>
  weekdayName(addDays(SOME_MONDAY, day)),
);

export const slotOf = (day: string, time: string): Slot => `${day} ${time}`;
export const dayOf = (slot: Slot) => slot.slice(0, 10);
export const timeOf = (slot: Slot) => slot.slice(11);
export const momentOf = (slot: Slot, timezone: string): number =>
  momentAt(dayOf(slot), timeOf(slot), timezone);

const timesOf = ({ time, moreTimes }: DatesForm): string[] =>
  [...new Set([time, ...moreTimes])].filter((one) => one !== null).toSorted();
/** More than one start on a day, so a day alone does not say which one is meant. */
export const hasTimes = (form: DatesForm) => new Set(datesOf(form).map(timeOf)).size > 1;

const daysOfPattern = ({ date, until, weekdays }: DatesForm): string[] => {
  if (!date) {
    return [];
  }
  if (weekdays.length === 0) {
    return [date];
  }
  const days: string[] = [];
  for (let day = date; until !== null && day <= until; day = addDays(day, 1)) {
    if (weekdays.includes(weekday(day))) {
      days.push(day);
    }
  }
  return days;
};

const pattern = (form: DatesForm): Slot[] =>
  daysOfPattern(form).flatMap((day) => timesOf(form).map((time) => slotOf(day, time)));

/** All of them, the first one first. */
export const datesOf = (form: DatesForm): Slot[] =>
  [
    ...new Set([...pattern(form).filter((slot) => !form.without.includes(slot)), ...form.extra]),
  ].toSorted();

export const takeOut = ({ without, extra }: DatesForm, slot: Slot) => ({
  without: [...without, slot],
  extra: extra.filter((one) => one !== slot),
});
/** Also takes a date back in that was taken out. */
export const putIn = (form: DatesForm, slot: Slot) => ({
  without: form.without.filter((one) => one !== slot),
  extra: pattern(form).includes(slot) ? form.extra : [...form.extra, slot],
});

/** `nth` 0 is the first start time. Dates that were taken out or added at the old time go along, or they would be back at the new one. */
export const withTime = (
  { time, moreTimes, without, extra }: DatesForm,
  nth: number,
  to: string,
) => {
  const from = nth === 0 ? time : moreTimes[nth - 1];
  const moved = (slot: Slot) => (timeOf(slot) === from ? slotOf(dayOf(slot), to) : slot);
  const times = nth === 0 ? { time: to } : { moreTimes: moreTimes.with(nth - 1, to) };
  return { ...times, without: without.map(moved), extra: extra.map(moved) };
};

export const withoutTime = ({ moreTimes }: DatesForm, nth: number) => ({
  moreTimes: moreTimes.toSpliced(nth - 1, 1),
});

/** Until somebody chooses the days of the week, it is that of the first day. */
export const withFirstDay = ({ date, weekdays }: DatesForm, first: string) => {
  const isOurs =
    weekdays.length === 0 ||
    (weekdays.length === 1 && date !== null && weekdays[0] === weekday(date));
  return { date: first, weekdays: isOurs ? [weekday(first)] : weekdays };
};

const joined = (words: string[]) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
/** "7:30 pm", as everywhere else. */
export const clockWords = (time: string) => eventDate(`${SOME_MONDAY}T${time}:00Z`, 'UTC').time;
const dayWords = (day: string, withYear = false) => {
  const { date, month, year } = dayParts(day);
  return `${date} ${month}${withYear ? ` ${year}` : ''}`;
};

/** "12 dates: every Saturday, 6:00 am, from 2 January to 20 March." Null while there are none. */
export const datesInWords = (form: DatesForm): string | null => {
  const dates = datesOf(form);
  if (dates.length === 0) {
    return null;
  }
  const count = plural(dates.length, 'date');
  const several = hasTimes(form);
  const named = (slot: Slot) =>
    `${dayWords(dayOf(slot))}${several ? `, ${clockWords(timeOf(slot))}` : ''}`;
  const isRegular = form.weekdays.length > 0 && form.until !== null;
  if (!isRegular) {
    return `${count}: ${dates.length > 12 ? `from ${named(dates[0]!)} to ${named(dates.at(-1)!)}` : joined(dates.map(named))}.`;
  }

  const regular = pattern(form);
  const kept = daysOfPattern(form);
  const [first = '', last = ''] = [kept[0], kept.at(-1)];
  const withYear = first.slice(0, 4) !== last.slice(0, 4);
  const days =
    form.weekdays.length === DAYS_OF_WEEK
      ? 'every day'
      : `every ${joined(form.weekdays.toSorted().map((day) => WEEKDAYS[day]!))}`;
  const missing = regular.filter((slot) => !dates.includes(slot));
  const added = dates.filter((slot) => !regular.includes(slot));
  const except =
    missing.length > MOST_NAMED ? `${missing.length} of them` : joined(missing.map(named));
  const also = added.length > MOST_NAMED ? `${added.length} other days` : joined(added.map(named));
  return `${count}: ${days}, ${joined(timesOf(form).map(clockWords))}, from ${dayWords(first, withYear)} to ${dayWords(last, withYear)}${except && `, but not on ${except}`}${also && `, and also on ${also}`}.`;
};

/** `least`: one when dates are added to an event that has some. */
export const datesErrors = (
  form: DatesForm,
  timezone: string,
  now: number,
  least = 2,
): Record<string, string> => {
  const errors: Record<string, string> = {};
  const { date, time, moreTimes, weekdays, until, extra } = form;
  if (!date) {
    errors.date = 'Choose the first date.';
  }
  if (!time) {
    errors.time = 'Choose a start time.';
  }
  moreTimes.forEach((one, at) => {
    if (one === null) {
      errors[`time:${at + 1}`] = 'Choose a start time, or take it out.';
    } else if ([time, ...moreTimes].indexOf(one) <= at) {
      errors[`time:${at + 1}`] = 'That start time is there already.';
    }
  });
  if (weekdays.length === 0 && extra.length === 0) {
    errors.weekdays = 'Choose at least one day of the week.';
  }
  if (weekdays.length > 0 && !until) {
    errors.until = 'Choose the last date.';
  }
  if (date && weekdays.length > 0 && until && until < date) {
    errors.until = 'The last date has to come after the first.';
  }
  if (Object.keys(errors).length > 0) {
    return errors;
  }

  const dates = datesOf(form);
  if (dates.length > 0 && momentOf(dates[0]!, timezone) <= now) {
    errors.time = PASSED;
  }
  if (dates.length === 0 && least === 1) {
    errors.dates = 'No date fits. Choose another day of the week, or a later last date.';
  } else if (dates.length < least) {
    errors.dates = 'A series needs at least 2 dates. For one, choose "One date" above.';
  }
  if (dates.length > MAX_SERIES_DATES) {
    errors.dates = `That is ${dates.length} dates. A series holds ${MAX_SERIES_DATES}. Choose an earlier last date, and add more later.`;
  }
  return errors;
};
