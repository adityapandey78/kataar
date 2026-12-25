import type { CLAIM_KIND } from '@/common/constants/idempotency.js';

export type Claim =
  | { kind: typeof CLAIM_KIND.CLAIMED }
  | { kind: typeof CLAIM_KIND.REPLAY; status: number; body: unknown }
  | { kind: typeof CLAIM_KIND.IN_PROGRESS }
  | { kind: typeof CLAIM_KIND.MISMATCH };
