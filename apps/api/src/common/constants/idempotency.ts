import { type ValueOf, valuesOf } from '@kataar/shared';

export const IDEMPOTENCY_STATE = {
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
} as const;
export type IdempotencyState = ValueOf<typeof IDEMPOTENCY_STATE>;
export const IDEMPOTENCY_STATES = valuesOf(IDEMPOTENCY_STATE);

/** What came of asking to run a request that carries an idempotency key. */
export const CLAIM_KIND = {
  /** Nobody has run it yet, so this request does. */
  CLAIMED: 'claimed',
  /** It ran before: its answer is given again. */
  REPLAY: 'replay',
  IN_PROGRESS: 'in_progress',
  /** The same key came with another request. */
  MISMATCH: 'mismatch',
} as const;
export type ClaimKind = ValueOf<typeof CLAIM_KIND>;
