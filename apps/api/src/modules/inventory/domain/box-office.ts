import { ORDER_ERROR, PAID_BY, type PaidBy } from '@kataar/shared';
import { ConflictError } from '@/common/errors/domain-error.js';

/** What the organizer took for places held at this price. A present costs nothing, and what costs nothing was not paid in cash. */
export const takenFor = (
  heldMinor: number,
  paidBy: PaidBy | null,
): { totalMinor: number; paidBy: PaidBy | null } => {
  if (paidBy === null) {
    return { totalMinor: heldMinor, paidBy };
  }
  return paidBy === PAID_BY.FREE || heldMinor === 0
    ? { totalMinor: 0, paidBy: PAID_BY.FREE }
    : { totalMinor: heldMinor, paidBy };
};

/** Money that came through Kataar has to go back through it, and that is a refund. */
export const assertNotPaidThroughKataar = ({ checkoutId }: { checkoutId: string | null }): void => {
  if (checkoutId !== null) {
    throw new ConflictError(
      ORDER_ERROR.PAID_THROUGH_KATAAR,
      'This order was paid through Kataar. Refund it instead.',
    );
  }
};
