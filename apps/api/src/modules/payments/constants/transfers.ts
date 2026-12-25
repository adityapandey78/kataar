import type { ValueOf } from '@kataar/shared';

/** What the provider said to a transfer. */
export const TRANSFER_OUTCOME = {
  SENT: 'sent',
  REFUSED: 'refused',
} as const;
export type TransferOutcome = ValueOf<typeof TRANSFER_OUTCOME>;
