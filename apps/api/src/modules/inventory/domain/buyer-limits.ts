import { HOLD_ERROR } from '@kataar/shared';
import { ConflictError } from '@/common/errors/domain-error.js';

/** What a buyer has done at one event so far. */
export interface BuyerRecord {
  /** Bought and not given back. */
  tickets: number;
  boughtInTurn: boolean;
  /**
   * How often they lately (`unpaidSince`) held tickets and did not buy them. Letting them go counts like letting the time run out, or
   * whoever let go a second before that and held them again could keep them for ever.
   */
  unpaid: number;
}

/** Enough to change one's mind, too few to keep seats off sale by holding them again and again. */
const MAX_UNPAID = 10;
const HOUR_MS = 3_600_000;

/**
 * Since when unpaid holds count. Twice as long as it takes to let that many run out, so that nobody keeps the same seats for more than
 * half of the time, however long a hold lasts at this event.
 */
export const unpaidSince = (now: Date, holdTtlSeconds: number) =>
  new Date(now.getTime() - Math.max(HOUR_MS, 2 * MAX_UNPAID * holdTtlSeconds * 1000));

export const assertWithinPersonLimit = (
  max: number | null,
  tickets: number,
  quantity: number,
): void => {
  if (max === null || tickets + quantity <= max) {
    return;
  }
  const left = Math.max(0, max - tickets);
  let message = `You can take ${left} more ${left === 1 ? 'ticket' : 'tickets'} for this event.`;
  if (left === 0) {
    message = `You have ${tickets} ${tickets === 1 ? 'ticket' : 'tickets'} for this event, the most for one person.`;
  }
  throw new ConflictError(HOLD_ERROR.PERSON_LIMIT, message, { max, left });
};

export const assertBuyerMayHold = (
  event: { maxTicketsPerPerson: number | null },
  { tickets, boughtInTurn, unpaid }: BuyerRecord,
  quantity: number,
): void => {
  // Before the turn: whoever has the most must not be told to queue for more
  assertWithinPersonLimit(event.maxTicketsPerPerson, tickets, quantity);
  if (boughtInTurn) {
    throw new ConflictError(
      HOLD_ERROR.ADMISSION_USED,
      'You have already bought tickets in this turn. To buy more, join the line again.',
    );
  }
  if (unpaid >= MAX_UNPAID) {
    throw new ConflictError(
      HOLD_ERROR.TOO_MANY_UNPAID,
      `You have held tickets ${MAX_UNPAID} times without buying. Try again later.`,
    );
  }
};
