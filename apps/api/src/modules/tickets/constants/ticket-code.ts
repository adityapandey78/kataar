import type { ValueOf } from '@kataar/shared';

/** Why a ticket code is not accepted. */
export const TICKET_CODE_REFUSAL = {
  FORGED: 'forged',
  WRONG_EVENT: 'wrong_event',
  STALE: 'stale',
} as const;
export type TicketCodeRefusal = ValueOf<typeof TICKET_CODE_REFUSAL>;
