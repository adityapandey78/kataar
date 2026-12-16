import { SetMetadata } from '@nestjs/common';

export const IDEMPOTENCY_EXEMPT = 'kataar:idempotency-exempt';

/**
 * For routes whose response holds a secret (e.g. a new API key): the response must never be stored,
 * so the Idempotency-Key header is ignored and a retry runs again.
 */
export const IdempotencyExempt = () => SetMetadata(IDEMPOTENCY_EXEMPT, true);
