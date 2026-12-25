import { TICKET_STATUS } from '@kataar/shared';
import type { MyHold, MyTicket, MyTickets } from '@/common/services/my-tickets';

/** What someone already has of an event: tickets, and seats they are holding. */
export const mineAt = (
  eventId: string,
  { holds, tickets }: MyTickets,
): { hold: MyHold | null; tickets: MyTicket[] } => {
  return {
    hold: holds.find(({ event }) => event.id === eventId) ?? null,
    tickets: tickets.filter(
      ({ event, status }) => event.id === eventId && status === TICKET_STATUS.VALID,
    ),
  };
};
