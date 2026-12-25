import { valuesOf } from '../helpers/values-of.ts';
import type { ValueOf } from '../types/helpers.ts';

/** Why tickets could not be from the batch the buyer saw. `too_few`: there are some, and not enough for all of these. */
export const BATCH_OVER_REASON = {
  ENDED: 'ended',
  SOLD_OUT: 'sold_out',
  TOO_FEW: 'too_few',
} as const;
export type BatchOverReason = ValueOf<typeof BATCH_OVER_REASON>;

export const HOLD_STATUS = {
  ACTIVE: 'active',
  CONFIRMED: 'confirmed',
  RELEASED: 'released',
  EXPIRED: 'expired',
} as const;
export type HoldStatus = ValueOf<typeof HOLD_STATUS>;
export const HOLD_STATUSES = valuesOf(HOLD_STATUS);
