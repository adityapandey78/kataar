import { differenceInMilliseconds } from 'date-fns';
import { DAY_MS, endOf, EVENT_ERROR, HOUR_MS, MAX_EVENT_DAYS, salesEndOf } from '@kataar/shared';
import { ConflictError, DomainError } from '@/common/errors/domain-error.js';
import type { EventEnd, EventTimes } from '@/modules/catalog/types/domain.js';

/** No evening is guessed to be longer. */
const LONGEST_GUESS_HOURS = 6;

/** All that the times of a draft have to fulfil. */
export const assertDraftTimesFit = (times: EventTimes, endIsGuess: boolean, now: Date): void => {
  assertStillToCome(times, now);
  assertTimesFit(times);
  if (endIsGuess) {
    assertGuessIsShort(times);
  }
};

/** In this order: sales open, doors, start, end. Sales end at any time after they open, up to the end. */
export const assertTimesFit = (event: EventTimes): void => {
  assertEndAndDoorsFit(event);
  assertSalesTimesFit(event);
};

const assertEndAndDoorsFit = ({
  startsAt,
  endsAt,
  doorsAt,
}: Pick<EventTimes, 'startsAt' | 'endsAt' | 'doorsAt'>): void => {
  if (endsAt && endsAt <= startsAt) {
    throw new DomainError(
      EVENT_ERROR.ENDS_BEFORE_START,
      'The event ends before it starts. Check the end.',
    );
  }
  if (endsAt && differenceInMilliseconds(endsAt, startsAt) > MAX_EVENT_DAYS * DAY_MS) {
    throw new DomainError(EVENT_ERROR.TOO_LONG, 'An event lasts a year at most. Check the end.');
  }
  if (doorsAt && (doorsAt > startsAt || differenceInMilliseconds(startsAt, doorsAt) > DAY_MS)) {
    throw new DomainError(
      EVENT_ERROR.INVALID_DOORS,
      'Doors open before the start, and at most a day before.',
    );
  }
};

const assertSalesTimesFit = (event: EventTimes): void => {
  const { startsAt, salesOpenAt, salesEndAt } = event;
  if (salesOpenAt && salesOpenAt >= startsAt) {
    throw new DomainError(
      EVENT_ERROR.SALES_OPEN_AFTER_START,
      'Sales would open after the event starts. Choose an earlier time.',
    );
  }
  if (salesEndAt && salesEndAt > endOf(event)) {
    throw new DomainError(
      EVENT_ERROR.SALES_END_AFTER_EVENT,
      'Sales would go on after the event. Choose an earlier time for their end.',
    );
  }
  if (salesOpenAt && salesEndAt && salesEndAt <= salesOpenAt) {
    throw new DomainError(
      EVENT_ERROR.SALES_END_BEFORE_OPENING,
      'Sales would end before they open.',
    );
  }
};

/** A guess can still move once tickets are sold, and the money leaves two days after the end. So nobody calls the end of a festival a guess, sells, and brings its payout forward. */
export const assertGuessIsShort = ({
  startsAt,
  endsAt,
}: Pick<EventTimes, 'startsAt' | 'endsAt'>): void => {
  if (endsAt && differenceInMilliseconds(endsAt, startsAt) > LONGEST_GUESS_HOURS * HOUR_MS) {
    throw new DomainError(
      EVENT_ERROR.GUESS_TOO_LONG,
      `An end that is only a guess is ${LONGEST_GUESS_HOURS} hours after the start at most. Leave endIsGuess out: you have said when it ends.`,
    );
  }
};

/** What is put on sale has not started, and somebody can still buy it. */
export const assertStillToCome = (
  event: Pick<EventTimes, 'startsAt' | 'salesEndAt'>,
  now: Date,
): void => {
  if (event.startsAt <= now) {
    throw new DomainError(
      EVENT_ERROR.STARTS_IN_PAST,
      'The start time has passed. Choose a later one.',
    );
  }
  if (salesEndOf(event) <= now) {
    throw new DomainError(
      EVENT_ERROR.SALES_END_IN_PAST,
      'The time when sales end has passed. Choose a later one.',
    );
  }
};

/** Buyers plan their way home by the end. It moves once: when somebody puts right what a form has guessed, or says it for the first time. */
export const canChangeEnd = ({ endsAt, endIsGuess, startsAt }: EventEnd, now: Date): boolean =>
  startsAt > now && (endsAt === null || endIsGuess);

export const assertCanChangeEnd = (event: EventEnd, now: Date): void => {
  if (event.startsAt <= now) {
    throw new ConflictError(
      EVENT_ERROR.HAS_STARTED,
      'The event has started, so its end stays as it is.',
    );
  }
  if (!canChangeEnd(event, now)) {
    throw new ConflictError(
      EVENT_ERROR.END_IS_SAID,
      'Buyers have been told when this event ends, so that stays as it is.',
    );
  }
};

/** Until sales open nobody has bought, so their time can still move. */
export const assertSalesNotOpened = (salesOpenAt: Date | null, now: Date): void => {
  if (!salesOpenAt || salesOpenAt <= now) {
    throw new ConflictError(
      EVENT_ERROR.SALES_OPENED,
      'Sales have already opened. To stop them, close sales.',
    );
  }
};

export const assertOpensInFuture = (salesOpenAt: Date, now: Date): void => {
  if (salesOpenAt <= now) {
    throw new DomainError(
      EVENT_ERROR.SALES_OPEN_IN_PAST,
      'That time has passed. Choose a later one, or open sales now.',
    );
  }
};
