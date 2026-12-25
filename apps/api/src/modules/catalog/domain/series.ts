import { daysOf, MAX_SERIES_DATES } from '@kataar/shared';
import { DomainError } from '@/common/errors/domain-error.js';
import type { EventTimes } from '@/modules/catalog/domain/event-rules.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Places that are put on sale in one go. ponytail: a row for each seat, all in one transaction, which takes some seconds; a job of the worker when an organizer has more. */
export const MOST_SEATS_AT_ONCE = 200_000;

/** `starts` are those of all coming dates, the new ones among them. */
export function assertDatesFit(starts: Date[]): void {
  if (starts.length > MAX_SERIES_DATES) {
    throw new DomainError('series.too_many_dates', `That would be ${starts.length} coming dates. A series holds ${MAX_SERIES_DATES}. Take some out, and add more later.`);
  }
  if (new Set(starts.map(Number)).size < starts.length) throw new DomainError('series.same_start', 'Two dates of this series start at the same time. Take one out.');
}

export function assertFitInOneGo(seats: number, dates: number): void {
  if (dates > 1 && seats > MOST_SEATS_AT_ONCE) {
    throw new DomainError('series.too_many_seats', `These ${dates} dates have ${seats.toLocaleString('en-IN')} seats together, which is too many for one go. Put them on sale one by one.`);
  }
}

export function assertHasDates(event: { seriesId: string | null }): asserts event is { seriesId: string } {
  if (event.seriesId === null) throw new DomainError('series.pass_without_dates', 'This event has one date. Add more dates first, and then a pass for all of them.');
}

export function assertIsDate(event: { isPass: boolean }): void {
  if (event.isPass) throw new DomainError('series.pass_has_no_dates', 'This is a pass for all dates. Add the dates to one of them.');
}

const sinceMidnight = (at: Date) => at.getTime() % DAY_MS;
/** At the same time of day, whichever day it is. */
export const isSameTime = (one: Pick<EventTimes, 'startsAt'>, other: Pick<EventTimes, 'startsAt'>) => sinceMidnight(one.startsAt) === sinceMidnight(other.startsAt);
/** Of the calendar at the venue. */
function daysBetween(one: Date, other: Date, timezone: string): number {
  const dayOf = (startsAt: Date) => Date.parse(daysOf({ startsAt }, timezone).first);
  return Math.round((dayOf(other) - dayOf(one)) / DAY_MS);
}
const later = (at: Date | null, by: number) => at && new Date(at.getTime() + by);

/**
 * The times of another date of a series, after one of them has changed for all. Each keeps its day. What began at the same time of day
 * goes along with the new time, end and doors: a trek at six is at seven now. An afternoon show stays where it is.
 * ponytail: a day has 24 hours here. Where clocks are changed, dates on both sides of that night do not go along. India has no such night.
 */
export function alongWith(other: EventTimes, before: EventTimes, after: EventTimes, timezone: string): EventTimes {
  if (!isSameTime(other, before)) return { ...other, salesOpenAt: after.salesOpenAt };
  const moved = after.startsAt.getTime() - before.startsAt.getTime();
  // From 11 pm to 1 am of the same night is two hours on. A date that goes to another day takes only its new time to the others.
  const by = Math.abs(moved) < DAY_MS ? moved : moved - daysBetween(before.startsAt, after.startsAt, timezone) * DAY_MS;
  const startsAt = new Date(other.startsAt.getTime() + by);
  const like = (at: Date | null) => later(at, startsAt.getTime() - after.startsAt.getTime());
  return { startsAt, endsAt: like(after.endsAt), doorsAt: like(after.doorsAt), salesOpenAt: after.salesOpenAt, salesEndAt: like(after.salesEndAt) };
}
