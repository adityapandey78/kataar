import { addMilliseconds, differenceInMilliseconds, subHours } from 'date-fns';
import { maxBy } from 'es-toolkit';
import {
  DAY_MS,
  daysOf,
  endOf,
  MAX_SERIES_DATES,
  NIGHT_ENDS_HOUR,
  passToCancelFirst,
  SERIES_ERROR,
} from '@kataar/shared';
import { ConflictError, DomainError } from '@/common/errors/domain-error.js';
import { shiftDate } from '@/common/helpers/dates.js';
import type {
  AssertIsInSeries,
  EventTimes,
  SharedSection,
} from '@/modules/catalog/types/domain.js';

/** Places that are put on sale in one go. ponytail: a row for each seat, all in one transaction, which takes some seconds; a job of the worker when an organizer has more. */
export const MAX_SEATS_AT_ONCE = 200_000;

/** `starts`: when each coming date begins, the new ones among them. */
export const assertDatesFit = (starts: Date[]): void => {
  if (starts.length > MAX_SERIES_DATES) {
    throw new DomainError(
      SERIES_ERROR.TOO_MANY_DATES,
      `That would be ${starts.length} coming dates. A series holds ${MAX_SERIES_DATES}. Take some out, and add more later.`,
    );
  }
  if (new Set(starts.map(Number)).size < starts.length) {
    throw new DomainError(
      SERIES_ERROR.SAME_START,
      'Two dates of this series would start at the same time. Take one out, or choose another time for it.',
    );
  }
};

export const assertNotTooManySeats = (seats: number, dates: number): void => {
  if (dates > 1 && seats > MAX_SEATS_AT_ONCE) {
    throw new DomainError(
      SERIES_ERROR.TOO_MANY_SEATS,
      `These ${dates} dates have ${seats.toLocaleString('en-IN')} seats together, which is too many for one go. Put them on sale one by one.`,
    );
  }
};

export const assertIsInSeries: AssertIsInSeries = (event) => {
  if (event.seriesId === null) {
    throw new DomainError(
      SERIES_ERROR.PASS_WITHOUT_DATES,
      'This event has one date. Add more dates first, and then a pass for all of them.',
    );
  }
};

export const assertIsDate = (event: { isPass: boolean }): void => {
  if (event.isPass) {
    throw new DomainError(
      SERIES_ERROR.PASS_HAS_NO_DATES,
      'This is a pass and no date of the series. Ask one of its dates.',
    );
  }
};

/** Whoever has a pass comes on every date, so each date and the passes are in the venue together. */
export const assertPassFits = (sections: SharedSection[]): void => {
  const fullSection = sections.find(
    ({ capacity, placesForPasses, placesForDate }) => placesForPasses + placesForDate > capacity,
  );
  if (fullSection) {
    throw new DomainError(
      SERIES_ERROR.PASS_TOO_BIG,
      `${fullSection.name} has ${explainWhyPassIsTooBig(fullSection)}. Sell fewer places on the dates or with the pass.`,
    );
  }
};

const explainWhyPassIsTooBig = ({ capacity, placesForPasses, placesForDate }: SharedSection) => {
  if (placesForDate >= capacity) {
    return `${formatCount(capacity)} places, and the dates sell all of them, so none is left for a pass`;
  }
  return `${formatCount(capacity)} places. A date sells ${formatCount(placesForDate)} of them and the pass ${formatCount(placesForPasses)}, which is too many together`;
};

const formatCount = (places: number) => places.toLocaleString('en-IN');

/** Nobody can come with a pass once its last date is off. */
export const assertPassIsCancelledFirst = (
  othersOfSeries: { id: string; isPass: boolean }[],
): void => {
  const passId = passToCancelFirst(othersOfSeries);
  if (passId !== null) {
    throw new ConflictError(
      SERIES_ERROR.CANCEL_PASS_FIRST,
      'This is the last date that is not cancelled, and there is still a pass for all dates. Cancel the pass first, so that its buyers get their money back too.',
      { passId },
    );
  }
};

/** The one that ends last: a pass is over with its last date, also when nobody said when it ends. */
export const findLastToEnd = <T extends Pick<EventTimes, 'startsAt' | 'endsAt'>>(
  events: [T, ...T[]],
): T => maxBy(events, (event) => endOf(event).getTime())!;

/** `others`: what else its series has and is not cancelled, drafts too. */
export const assertPassKeepsADate = (
  event: { isPass: boolean },
  others: { isPass: boolean }[],
): void => {
  if (!event.isPass && others.length > 0 && others.every(({ isPass }) => isPass)) {
    throw new ConflictError(
      SERIES_ERROR.PASS_NEEDS_A_DATE,
      'This is the last date of a series that has a pass, and a pass without dates is a ticket for nothing. Delete the pass first, or cancel it if it has been on sale.',
    );
  }
};

/** Whichever day each of them is on. */
export const isSameTimeOfDay = (
  event: Pick<EventTimes, 'startsAt'>,
  other: Pick<EventTimes, 'startsAt'>,
): boolean => event.startsAt.getTime() % DAY_MS === other.startsAt.getTime() % DAY_MS;

/**
 * The new times of `date`, another date of a series, after one has changed from `before` to `after` for all of them. Each keeps its day. A date that began at the same time
 * of day takes over the new start, end and doors: a trek at six is at seven now. An afternoon show stays where it is.
 * ponytail: a day has 24 hours here. Where clocks are changed, dates on both sides of that night do not go along. India has no such night.
 */
export const shiftWithSeries = (
  date: EventTimes,
  before: EventTimes,
  after: EventTimes,
  timezone: string,
): EventTimes => {
  if (!isSameTimeOfDay(date, before)) {
    const { startsAt, endsAt, doorsAt, salesEndAt } = date;
    return { startsAt, endsAt, doorsAt, salesOpenAt: after.salesOpenAt, salesEndAt };
  }
  // When the changed date goes to another day, the others take over only its new time
  const timeOfDayChangeMs =
    differenceInMilliseconds(after.startsAt, before.startsAt) -
    countDaysBetween(before.startsAt, after.startsAt, timezone) * DAY_MS;
  const startsAt = addMilliseconds(date.startsAt, timeOfDayChangeMs);
  const daysApartMs = differenceInMilliseconds(startsAt, after.startsAt);
  return {
    startsAt,
    endsAt: shiftDate(after.endsAt, daysApartMs),
    doorsAt: shiftDate(after.doorsAt, daysApartMs),
    salesOpenAt: after.salesOpenAt,
    salesEndAt: shiftDate(after.salesEndAt, daysApartMs),
  };
};

/** By the calendar at the venue. Between 11 pm and 1 am there is none: that is the same night. */
const countDaysBetween = (from: Date, to: Date, timezone: string): number => {
  const dayOf = (moment: Date) => daysOf({ startsAt: moment }, timezone).first;
  const nightOf = (moment: Date) => dayOf(subHours(moment, NIGHT_ENDS_HOUR));
  if (nightOf(from) === nightOf(to)) {
    return 0;
  }
  return Math.round((Date.parse(dayOf(to)) - Date.parse(dayOf(from))) / DAY_MS);
};
