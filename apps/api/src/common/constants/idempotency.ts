import { type ValueOf, valuesOf } from '@kataar/shared';

export const IDEMPOTENCY_STATE = {
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
} as const;
export type IdempotencyState = ValueOf<typeof IDEMPOTENCY_STATE>;
export const IDEMPOTENCY_STATES = valuesOf(IDEMPOTENCY_STATE);

export const CLAIM_KIND = {
  CLAIMED: 'claimed',
  REPLAY: 'replay',
  IN_PROGRESS: 'in_progress',
  MISMATCH: 'mismatch',
} as const;
export type ClaimKind = ValueOf<typeof CLAIM_KIND>;
