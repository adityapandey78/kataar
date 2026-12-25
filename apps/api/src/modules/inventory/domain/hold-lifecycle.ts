import {
  EVENT_STATUS,
  type EventStatus,
  HOLD_ERROR,
  HOLD_STATUS,
  type HoldStatus,
  salesEndOf,
} from '@kataar/shared';
import { SEAT_STATUS, type SeatStatus } from '@/common/constants/inventory.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import { RELEASE_ACTION, type ReleaseAction } from '@/modules/inventory/constants/inventory.js';

/** A seat held by a hold that has passed its expiry is free again: correctness never waits on a cleanup job. */
export const isSeatFree = (
  seat: { status: SeatStatus; holdExpiresAt: Date | null },
  now: Date,
): boolean => {
  switch (seat.status) {
    case SEAT_STATUS.AVAILABLE:
      return true;
    case SEAT_STATUS.HELD:
      return seat.holdExpiresAt !== null && seat.holdExpiresAt.getTime() <= now.getTime();
    case SEAT_STATUS.SOLD:
      return false;
  }
};

export const assertEventOnSale = (status: EventStatus): void => {
  switch (status) {
    case EVENT_STATUS.ON_SALE:
      return;
    case EVENT_STATUS.DRAFT:
      throw new ConflictError(
        HOLD_ERROR.EVENT_NOT_ON_SALE,
        'Tickets for this event are not on sale yet',
      );
    case EVENT_STATUS.CLOSED:
      throw new ConflictError(HOLD_ERROR.EVENT_NOT_ON_SALE, 'Sales for this event are closed');
  }
};

/** Counts at once, also for those who have their seats and have not begun to pay. */
export const assertNotStopped = (stopped: boolean): void => {
  if (stopped) {
    throw new ConflictError(
      HOLD_ERROR.EVENT_STOPPED,
      'Kataar has stopped the sales of this event for now.',
    );
  }
};

/** Nothing of an event that is off is sold any more, not even to somebody who has paid: that money goes back like a payment that came too late. */
export const assertNotCancelled = (cancelled: boolean): void => {
  if (cancelled) {
    throw new ConflictError(
      HOLD_ERROR.EVENT_CANCELLED,
      'The organizer has cancelled this event. If you have paid, you get all of it back.',
    );
  }
};

/** Only buyers wait for the opening. The organizer can sell before it. */
export const assertSalesOpen = (salesOpenAt: Date | null, now: Date): void => {
  if (salesOpenAt && now.getTime() < salesOpenAt.getTime()) {
    throw new ConflictError(HOLD_ERROR.SALES_NOT_OPEN, 'Sales for this event have not opened yet', {
      salesOpenAt,
    });
  }
};

/**
 * For an event with a waiting room, only the gate lets buyers in. A turn from before the opening does not count: the opening was
 * moved after the gate had already begun, or it is that of a later batch, and there is a new draw.
 */
export const assertAdmitted = (
  event: { waitingRoom: boolean; salesOpenAt: Date | null },
  admittedAt: Date | null,
): void => {
  if (event.waitingRoom && (!admittedAt || admittedAt < (event.salesOpenAt ?? admittedAt))) {
    throw new ConflictError(
      HOLD_ERROR.NOT_ADMITTED,
      'This event has a waiting room. Wait for your turn there first',
    );
  }
};

/** Moments as they are in the table, or as numbers, as the gate is told them. */
export interface SalesEnd {
  startsAt: Date | number;
  /** Null: when the event starts. */
  salesEndAt?: Date | number | null;
}

/** Only buyers stop here. The organizer can go on selling at the door. */
export const assertStillSelling = (event: SalesEnd, now: Date): void => {
  if (now.getTime() < Number(salesEndOf(event))) {
    return;
  }
  if (event.salesEndAt) {
    throw new ConflictError(HOLD_ERROR.SALES_ENDED, 'Online sales for this event have ended');
  }
  throw new ConflictError(
    HOLD_ERROR.EVENT_STARTED,
    'This event has started, so its tickets are no longer sold here',
  );
};

export const assertConfirmable = (
  hold: { status: HoldStatus; expiresAt: Date },
  now: Date,
): void => {
  switch (hold.status) {
    case HOLD_STATUS.ACTIVE:
      if (now.getTime() >= hold.expiresAt.getTime()) {
        throw new ConflictError(
          HOLD_ERROR.EXPIRED,
          'Time ran out, and these tickets went back on sale.',
        );
      }
      return;
    case HOLD_STATUS.CONFIRMED:
    case HOLD_STATUS.RELEASED:
    case HOLD_STATUS.EXPIRED:
      throw new ConflictError(HOLD_ERROR.NOT_ACTIVE, 'These tickets are no longer held.');
  }
};

/** An active hold past its expiry reads as expired, even before anything has taken its seats back. */
export const visibleHoldStatus = (
  hold: { status: HoldStatus; expiresAt: Date },
  now: Date,
): HoldStatus => {
  return hold.status === HOLD_STATUS.ACTIVE && now.getTime() >= hold.expiresAt.getTime()
    ? HOLD_STATUS.EXPIRED
    : hold.status;
};

/** Releasing twice is safe; releasing sold tickets is not allowed. */
export const releaseAction = (status: HoldStatus): ReleaseAction => {
  switch (status) {
    case HOLD_STATUS.ACTIVE:
      return RELEASE_ACTION.FREE_INVENTORY;
    case HOLD_STATUS.RELEASED:
    case HOLD_STATUS.EXPIRED:
      return RELEASE_ACTION.NOTHING;
    case HOLD_STATUS.CONFIRMED:
      throw new ConflictError(
        HOLD_ERROR.ALREADY_CONFIRMED,
        'These tickets are already sold, so they cannot be let go.',
      );
  }
};

/**
 * While a checkout's payment is open and the hold has not expired, only that checkout may confirm the hold, and
 * nobody may release it: the buyer may be paying at that moment. `actingCheckoutId` is null for a direct call.
 */
export const assertNoOpenPayment = (
  hold: { checkoutId: string | null; expiresAt: Date },
  now: Date,
  actingCheckoutId: string | null,
): void => {
  if (hold.checkoutId === null || hold.checkoutId === actingCheckoutId) {
    return;
  }
  if (now.getTime() < hold.expiresAt.getTime()) {
    throw new ConflictError(
      HOLD_ERROR.CHECKOUT_IN_PROGRESS,
      'Payment for these tickets has started, so they cannot be let go or sold another way yet. If it is not finished, they go back on sale by themselves when the time runs out.',
    );
  }
};
