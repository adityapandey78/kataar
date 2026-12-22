import { ConflictError } from '../../../common/errors/domain-error.js';
import type { EventStatus } from '../../catalog/domain/event-rules.js';

export const SEAT_STATUSES = ['available', 'held', 'sold'] as const;
export type SeatStatus = (typeof SEAT_STATUSES)[number];

export const HOLD_STATUSES = ['active', 'confirmed', 'released', 'expired'] as const;
export type HoldStatus = (typeof HOLD_STATUSES)[number];

/** A seat held by a hold that has passed its expiry is free again: correctness never waits on a cleanup job. */
export function isSeatFree(seat: { status: SeatStatus; holdExpiresAt: Date | null }, now: Date): boolean {
  switch (seat.status) {
    case 'available':
      return true;
    case 'held':
      return seat.holdExpiresAt !== null && seat.holdExpiresAt.getTime() <= now.getTime();
    case 'sold':
      return false;
  }
}

export function assertEventOnSale(status: EventStatus): void {
  if (status !== 'on_sale') throw new ConflictError('hold.event_not_on_sale', `Tickets are not on sale (event is ${status})`);
}

export function assertConfirmable(hold: { status: HoldStatus; expiresAt: Date }, now: Date): void {
  switch (hold.status) {
    case 'active':
      if (now.getTime() >= hold.expiresAt.getTime()) throw new ConflictError('hold.expired', 'This hold has expired');
      return;
    case 'confirmed':
    case 'released':
    case 'expired':
      throw new ConflictError('hold.not_active', `This hold is ${hold.status}`);
  }
}

/** An active hold past its expiry reads as expired, even before anything has taken its seats back. */
export function visibleHoldStatus(hold: { status: HoldStatus; expiresAt: Date }, now: Date): HoldStatus {
  return hold.status === 'active' && now.getTime() >= hold.expiresAt.getTime() ? 'expired' : hold.status;
}

export type ReleaseAction = 'free_inventory' | 'nothing';

/** Releasing twice is safe; releasing sold tickets is not allowed. */
export function releaseAction(status: HoldStatus): ReleaseAction {
  switch (status) {
    case 'active':
      return 'free_inventory';
    case 'released':
    case 'expired':
      return 'nothing';
    case 'confirmed':
      throw new ConflictError('hold.already_confirmed', 'This hold is confirmed; its tickets are sold');
  }
}

/**
 * While a checkout's payment is open and the hold has not expired, only that checkout may confirm the hold, and
 * nobody may release it: the buyer may be paying at that moment. `actingCheckoutId` is null for a direct call.
 */
export function assertNoOpenPayment(hold: { checkoutId: string | null; expiresAt: Date }, now: Date, actingCheckoutId: string | null): void {
  if (hold.checkoutId === null || hold.checkoutId === actingCheckoutId) return;
  if (now.getTime() < hold.expiresAt.getTime()) {
    throw new ConflictError('hold.checkout_in_progress', 'A payment is open for this hold; wait for it to complete or expire');
  }
}
