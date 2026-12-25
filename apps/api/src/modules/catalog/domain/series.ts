import {
  daysOf,
  endOf,
  MAX_SERIES_DATES,
  NIGHT_ENDS_HOUR,
  passGoingFirst,
  SERIES_ERROR,
} from '@kataar/shared';
import { ConflictError, DomainError } from '@/common/errors/domain-error.js';
import type { EventTimes } from '@/modules/catalog/domain/event-rules.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Places that are put on sale in one go. ponytail: a row for each seat, all in one transaction, which takes some seconds; a job of the worker when an organizer has more. */
export const MOST_SEATS_AT_ONCE = 200_000;

/** `starts` are those of all coming dates, the new ones among them. */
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

export const assertFitInOneGo = (seats: number, dates: number): void => {
  if (dates > 1 && seats > MOST_SEATS_AT_ONCE) {
    throw new DomainError(
      SERIES_ERROR.TOO_MANY_SEATS,
      `These ${dates} dates have ${seats.toLocaleString('en-IN')} seats together, which is too many for one go. Put them on sale one by one.`,
    );
  }
};

type AssertHasDates = (event: { seriesId: string | null }) => asserts event is { seriesId: string };

export const assertHasDates: AssertHasDates = (event) => {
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

/** What a section sells: to those with a pass, and to those of the date that sells the most. */
export interface SharedSection {
  name: string;
  capacity: number;
  ofPasses: number;
  ofDate: number;
}

/** Whoever has a pass comes on every date, so each date and the passes are in the venue together. */
export const assertPassFits = (sections: SharedSection[]): void => {
  const full = sections.find(({ capacity, ofPasses, ofDate }) => ofPasses + ofDate > capacity);
  if (!full) {
    return;
  }
  const { name, capacity, ofPasses, ofDate } = full;
  const why =
    ofDate >= capacity
      ? `${inWords(capacity)}, and the dates sell all of them, so none is left for a pass`
      : `${inWords(capacity)}. A date sells ${ofDate.toLocaleString('en-IN')} of them and the pass ${ofPasses.toLocaleString('en-IN')}, which is too many together`;
  throw new DomainError(
    SERIES_ERROR.PASS_TOO_BIG,
    `${name} has ${why}. Sell fewer places on the dates or with the pass.`,
  );
};

const inWords = (places: number) => `${places.toLocaleString('en-IN')} places`;

/** Nobody can come with a pass once its last date is off. */
export const assertPassGoesFirst = (beside: { id: string; isPass: boolean }[]): void => {
  const passId = passGoingFirst(beside);
  if (passId !== null) {
    throw new ConflictError(
      SERIES_ERROR.CANCEL_PASS_FIRST,
      'This is the last date that is not cancelled, and there is still a pass for all dates. Cancel the pass first, so that its buyers get their money back too.',
      { passId },
    );
  }
};

/** The one that ends last: a pass is over with its last date, also when nobody said when it ends. */
export const lastOf = <T extends Pick<EventTimes, 'startsAt' | 'endsAt'>>(all: [T, ...T[]]): T =>
  all.reduce((last, one) => (endOf(one) > endOf(last) ? one : last));

/** `others` are what else its series has and is not cancelled, drafts too. */
export const assertPassKeepsDates = (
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

const sinceMidnight = (at: Date) => at.getTime() % DAY_MS;
/** At the same time of day, whichever day it is. */
export const isSameTime = (
  one: Pick<EventTimes, 'startsAt'>,
  other: Pick<EventTimes, 'startsAt'>,
) => sinceMidnight(one.startsAt) === sinceMidnight(other.startsAt);
/** Of the calendar at the venue. Between 11 pm and 1 am there is none: that is the same night. */
const daysBetween = (one: Date, other: Date, timezone: string): number => {
  const between = (day: (at: Date) => string) =>
    Math.round((Date.parse(day(other)) - Date.parse(day(one))) / DAY_MS);
  const dayOf = (at: Date) => daysOf({ startsAt: at }, timezone).first;
  const nightOf = (at: Date) => dayOf(new Date(at.getTime() - NIGHT_ENDS_HOUR * HOUR_MS));
  return between(nightOf) === 0 ? 0 : between(dayOf);
};
const later = (at: Date | null, by: number) => at && new Date(at.getTime() + by);

/**
 * The times of another date of a series, after one of them has changed for all. Each keeps its day. What began at the same time of day
 * goes along with the new time, end and doors: a trek at six is at seven now. An afternoon show stays where it is.
 * ponytail: a day has 24 hours here. Where clocks are changed, dates on both sides of that night do not go along. India has no such night.
 */
export const alongWith = (
  other: EventTimes,
  before: EventTimes,
  after: EventTimes,
  timezone: string,
): EventTimes => {
  if (!isSameTime(other, before)) {
    return {
      startsAt: other.startsAt,
      endsAt: other.endsAt,
      doorsAt: other.doorsAt,
      salesOpenAt: after.salesOpenAt,
      salesEndAt: other.salesEndAt,
    };
  }
  // A date that goes to another day takes only its new time to the others
  const by =
    after.startsAt.getTime() -
    before.startsAt.getTime() -
    daysBetween(before.startsAt, after.startsAt, timezone) * DAY_MS;
  const startsAt = new Date(other.startsAt.getTime() + by);
  const like = (at: Date | null) => later(at, startsAt.getTime() - after.startsAt.getTime());
  return {
    startsAt,
    endsAt: like(after.endsAt),
    doorsAt: like(after.doorsAt),
    salesOpenAt: after.salesOpenAt,
    salesEndAt: like(after.salesEndAt),
  };
};
