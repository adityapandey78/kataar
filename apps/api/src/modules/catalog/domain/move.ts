import { addHours, addMilliseconds, differenceInMilliseconds, max, min } from 'date-fns';
import {
  DAY_MS,
  endOf,
  EVENT_ERROR,
  MAX_EVENT_DAYS,
  MAX_MOVES_A_DAY,
  MOVE_NOTICE_HOURS,
  SERIES_ERROR,
} from '@kataar/shared';
import { ConflictError, DomainError } from '@/common/errors/domain-error.js';
import { isSameMoment, shiftDate } from '@/common/helpers/dates.js';
import {
  assertNotCancelled,
  assertNotStopped,
  assertPublished,
} from '@/modules/catalog/domain/event-state.js';
import type { EventTimes, MovableEvent, NewDate } from '@/modules/catalog/types/domain.js';

/**
 * The times of an event that takes place at another time. All that hangs on the start moves by as much: people who had two days to buy
 * before have them again. Only the opening of sales stays, which has been announced as a time of its own.
 */
export const timesAfterMove = (event: EventTimes, newDate: NewDate, now: Date): EventTimes => {
  const { startsAt } = newDate;
  const movedByMs = differenceInMilliseconds(startsAt, event.startsAt);
  const endsAt = newDate.endsAt ?? shiftDate(event.endsAt, movedByMs);
  const doorsAt =
    newDate.doorsAt === undefined ? shiftDate(event.doorsAt, movedByMs) : newDate.doorsAt;
  const salesEndAt = salesEndAfterMove(event, { startsAt, endsAt }, now);
  return { startsAt, endsAt, doorsAt, salesOpenAt: event.salesOpenAt, salesEndAt };
};

const salesEndAfterMove = (
  before: EventTimes,
  after: Pick<EventTimes, 'startsAt' | 'endsAt'>,
  now: Date,
): Date | null => {
  if (before.salesEndAt === null) {
    return null;
  }
  const didSellUntilEnd = isSameMoment(before.salesEndAt, before.endsAt);
  if (didSellUntilEnd) {
    return after.endsAt;
  }
  const movedByMs = differenceInMilliseconds(after.startsAt, before.startsAt);
  const salesEndAt = min([addMilliseconds(before.salesEndAt, movedByMs), endOf(after)]);
  // Moved to an earlier day, it may have passed. Then sales end now, and not before they opened
  return max([salesEndAt, now]);
};

export const isSameDate = (times: EventTimes, other: EventTimes): boolean =>
  isSameMoment(times.startsAt, other.startsAt) &&
  isSameMoment(times.endsAt, other.endsAt) &&
  isSameMoment(times.doorsAt, other.doorsAt);

/** Every buyer is written to, and may give the tickets back. A draft has no buyers, and is changed like any other draft. */
export const assertCanMove = (
  { status, cancelledAt, stoppedBecause, isPass, startsAt }: MovableEvent,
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

/** Of a new end alone nobody is written to, so it has its own rule (`assertCanChangeEnd`). */
export const assertStartChanges = (before: Date, after: Date): void => {
  if (isSameMoment(before, after)) {
    throw new DomainError(
      EVENT_ERROR.SAME_START,
      'It starts when it did before. Choose another day or another start time.',
    );
  }
};

/** Whoever would find out too late has no time to give the ticket back either: that ends with the new start. */
export const assertBuyersHearInTime = (before: Date, after: Date, now: Date): void => {
  if (after < before && after < addHours(now, MOVE_NOTICE_HOURS)) {
    throw new DomainError(
      EVENT_ERROR.MOVED_TOO_SOON,
      `An event moves to an earlier time only when it starts ${MOVE_NOTICE_HOURS} hours from now or later, so that everybody with a ticket hears of it in time. Choose a later one.`,
    );
  }
};

/** `moves`: its latest ones, the last first. */
export const assertNotMovedTooOften = (moves: { movedAt: Date }[], now: Date): void => {
  const oldestOfAllowed = moves[MAX_MOVES_A_DAY - 1];
  const againAt = oldestOfAllowed && addHours(oldestOfAllowed.movedAt, 24);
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
export const extendPassTimes = (pass: EventTimes, movedDate: EventTimes): EventTimes => {
  const startsAt = min([pass.startsAt, movedDate.startsAt]);
  const overAt = max([endOf(pass), endOf(movedDate)]);
  const endsAt = overAt > startsAt ? overAt : null;
  const { salesOpenAt } = pass;

  const wouldOpenTooLate = salesOpenAt !== null && salesOpenAt >= startsAt;
  const isTooLong = differenceInMilliseconds(overAt, startsAt) > MAX_EVENT_DAYS * DAY_MS;
  if (wouldOpenTooLate || isTooLong) {
    throw new DomainError(
      SERIES_ERROR.PASS_CANNOT_FOLLOW,
      'The pass for all dates would have to reach this one, and it cannot: its sales would open after its first date, or it would be longer than a year. Choose a day closer to the other dates.',
    );
  }

  const didSellUntilEnd = isSameMoment(pass.salesEndAt, pass.endsAt);
  return {
    startsAt,
    endsAt,
    doorsAt: shiftDate(pass.doorsAt, differenceInMilliseconds(startsAt, pass.startsAt)),
    salesOpenAt,
    salesEndAt: didSellUntilEnd ? endsAt : pass.salesEndAt,
  };
};
