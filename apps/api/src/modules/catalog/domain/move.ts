import {
  endOf,
  EVENT_ERROR,
  type EventStatus,
  MAX_EVENT_DAYS,
  MAX_MOVES_A_DAY,
  MOVE_NOTICE_HOURS,
  SERIES_ERROR,
} from '@kataar/shared';
import { ConflictError, DomainError } from '@/common/errors/domain-error.js';
import {
  assertNotCancelled,
  assertNotStopped,
  assertPublished,
  type EventTimes,
} from '@/modules/catalog/domain/event-rules.js';

/** What is left out moves along with the start. */
export interface NewDate {
  startsAt: Date;
  endsAt?: Date;
  /** Null: not said any more. */
  doorsAt?: Date | null;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const sooner = (one: Date, other: Date) => (one < other ? one : other);
const later = (one: Date, other: Date) => (one > other ? one : other);

/**
 * The times of an event that takes place at another time. All that hangs on the start goes along by as much: people who had two days to buy
 * before have them again. Only the opening of sales stays, which has been announced as a time of its own.
 */
export const movedTo = (event: EventTimes, to: NewDate, now: Date): EventTimes => {
  const by = to.startsAt.getTime() - event.startsAt.getTime();
  const along = (at: Date | null) => at && new Date(at.getTime() + by);
  const times = {
    startsAt: to.startsAt,
    endsAt: to.endsAt ?? along(event.endsAt),
    doorsAt: to.doorsAt === undefined ? along(event.doorsAt) : to.doorsAt,
    salesOpenAt: event.salesOpenAt,
  };
  if (event.salesEndAt === null) {
    return { ...times, salesEndAt: null };
  }
  if (event.salesEndAt.getTime() === event.endsAt?.getTime()) {
    return { ...times, salesEndAt: times.endsAt };
  }
  const salesEndAt = sooner(along(event.salesEndAt)!, endOf(times));
  // Moved to an earlier day, it may have passed. Then sales have ended, and not before they opened
  return { ...times, salesEndAt: salesEndAt < now ? now : salesEndAt };
};

export const isSameDate = (one: EventTimes, other: EventTimes): boolean =>
  one.startsAt.getTime() === other.startsAt.getTime() &&
  one.endsAt?.getTime() === other.endsAt?.getTime() &&
  one.doorsAt?.getTime() === other.doorsAt?.getTime();

type Movable = Pick<EventTimes, 'startsAt'> & {
  status: EventStatus;
  cancelledAt: Date | null;
  stoppedBecause: string | null;
  isPass: boolean;
};

/** Every buyer is written to, and may give the tickets back. A draft has no buyers, and is changed like any other draft. */
export const assertCanMove = (
  { status, cancelledAt, stoppedBecause, isPass, startsAt }: Movable,
  now: Date,
): void => {
  if (isPass) {
    throw new DomainError(
      SERIES_ERROR.PASS_CANNOT_MOVE,
      'This is a pass for all dates, so it has no date of its own. Move one of the dates.',
    );
  }
  assertPublished(status);
  assertNotCancelled(cancelledAt);
  assertNotStopped(stoppedBecause);
  if (startsAt <= now) {
    throw new ConflictError(
      EVENT_ERROR.HAS_STARTED,
      'The event has started, so its date stays as it is.',
    );
  }
};

/** Of a new end alone nobody is written to, so it has its own rule (`assertEndIsOpen`). */
export const assertMoves = (before: Date, after: Date): void => {
  if (before.getTime() === after.getTime()) {
    throw new DomainError(
      EVENT_ERROR.SAME_START,
      'It starts when it did before. Choose another day or another start time.',
    );
  }
};

/** Whoever would find out too late has no time to give the ticket back either: that ends with the new start. */
export const assertInTime = (before: Date, after: Date, now: Date): void => {
  if (after < before && after.getTime() - now.getTime() < MOVE_NOTICE_HOURS * HOUR_MS) {
    throw new DomainError(
      EVENT_ERROR.MOVED_TOO_SOON,
      `An event moves to an earlier time only when it starts ${MOVE_NOTICE_HOURS} hours from now or later, so that everybody with a ticket hears of it in time. Choose a later one.`,
    );
  }
};

/** `moves` are its latest ones, the last first. */
export const assertNotMovedTooOften = (moves: { movedAt: Date }[], now: Date): void => {
  const first = moves[MAX_MOVES_A_DAY - 1];
  const againAt = first && new Date(first.movedAt.getTime() + DAY_MS);
  if (againAt && now < againAt) {
    throw new ConflictError(
      EVENT_ERROR.MOVED_TOO_OFTEN,
      `This event was moved ${MAX_MOVES_A_DAY} times in 24 hours, and each time everybody with a ticket got an email. Move it again later.`,
      { againAt },
    );
  }
};

/**
 * The times of a pass for all dates once one of them has moved: from the first to the last, as before. It only grows. Its buyers paid for all
 * of it, so its money never leaves sooner than they were told.
 */
export const reaching = (pass: EventTimes, date: EventTimes): EventTimes => {
  const startsAt = sooner(pass.startsAt, date.startsAt);
  const overAt = later(endOf(pass), endOf(date));
  const endsAt = overAt > startsAt ? overAt : null;
  const { salesOpenAt } = pass;
  if (
    (salesOpenAt && salesOpenAt >= startsAt) ||
    overAt.getTime() - startsAt.getTime() > MAX_EVENT_DAYS * DAY_MS
  ) {
    throw new DomainError(
      SERIES_ERROR.PASS_CANNOT_FOLLOW,
      'The pass for all dates would have to reach this one, and it cannot: its sales would open after its first date, or it would be longer than a year. Choose a day closer to the other dates.',
    );
  }
  return {
    startsAt,
    endsAt,
    doorsAt:
      pass.doorsAt &&
      new Date(pass.doorsAt.getTime() + startsAt.getTime() - pass.startsAt.getTime()),
    salesOpenAt,
    salesEndAt: pass.salesEndAt?.getTime() === pass.endsAt?.getTime() ? endsAt : pass.salesEndAt,
  };
};
