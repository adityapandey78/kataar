import { TICKET_STATUS } from '@kataar/shared';
import type { MyHold, MyTicket, MyTickets } from '@/common/types/services';

export const findTicketsAndHold = (
  eventId: string,
  { holds, tickets }: MyTickets,
): { hold: MyHold | null; tickets: MyTicket[] } => ({
  hold: holds.find(({ event }) => event.id === eventId) ?? null,
  tickets: tickets.filter(
    ({ event, status }) => event.id === eventId && status === TICKET_STATUS.VALID,
  ),
});
