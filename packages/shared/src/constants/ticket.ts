import type { ValueOf } from '../types/helpers.ts';

export const TICKET_STATUS = { VALID: 'valid', CANCELLED: 'cancelled' } as const;
export type TicketStatus = ValueOf<typeof TICKET_STATUS>;
