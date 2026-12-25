import { RETURN_ERROR, returnBy } from '@kataar/shared';
import { ConflictError } from '@/common/errors/domain-error.js';

interface Returnable {
  /** When the event was last moved since these tickets were chosen. */
  movedAt: Date | null;
  startsAt: Date;
  eventCancelledAt: Date | null;
  checkoutId: string | null;
  totalMinor: number;
}

export const assertMayReturn = (
  { movedAt, startsAt, eventCancelledAt, checkoutId, totalMinor }: Returnable,
  now: Date,
): void => {
  // The tickets would be gone, and the money still with whoever took it
  if (checkoutId === null && totalMinor > 0) {
    throw new ConflictError(
      RETURN_ERROR.PAID_OUTSIDE,
      'You paid the organizer for these tickets, and not Kataar. Ask the organizer to take them back.',
    );
  }
  // Its money is on the way already, for everybody
  if (eventCancelledAt !== null) {
    throw new ConflictError(
      RETURN_ERROR.EVENT_CANCELLED,
      'This event is cancelled, and you get all your money back without doing anything.',
    );
  }
  if (movedAt === null) {
    throw new ConflictError(
      RETURN_ERROR.NOT_MOVED,
      'You can give tickets back here only after the event was moved to another date. Ask the organizer instead.',
    );
  }
  if (now >= returnBy(movedAt, startsAt)) {
    throw new ConflictError(
      RETURN_ERROR.TOO_LATE,
      'The time to give these tickets back is over. Ask the organizer instead.',
    );
  }
};
