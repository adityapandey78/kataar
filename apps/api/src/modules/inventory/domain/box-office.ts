import type { PaidBy } from '@kataar/shared';
import { ConflictError } from '@/common/errors/domain-error.js';

/** What the organizer took for places held at this price. A present costs nothing, and what costs nothing was not paid in cash. */
export const takenFor = (
  heldMinor: number,
  paidBy: PaidBy | null,
): { totalMinor: number; paidBy: PaidBy | null } => {
  if (paidBy === null) {
    return { totalMinor: heldMinor, paidBy };
  }
  return paidBy === 'free' || heldMinor === 0
    ? { totalMinor: 0, paidBy: 'free' }
    : { totalMinor: heldMinor, paidBy };
};

/** Money that came through Kataar has to go back through it, and that is a refund. */
export const assertNotPaidThroughKataar = ({ checkoutId }: { checkoutId: string | null }): void => {
  if (checkoutId !== null) {
    throw new ConflictError(
      'order.paid_through_kataar',
      'This order was paid through Kataar. Refund it instead.',
    );
  }
};
