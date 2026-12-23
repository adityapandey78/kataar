import { isOver } from '@/common/helpers/show-state';
import type { MyHold, MyTicket, MyTickets } from '@/common/services/my-tickets';

/** What someone already has of an event: tickets, and seats they are holding. */
export function mineAt(eventId: string, { now, holds, tickets }: MyTickets): { hold: MyHold | null; tickets: MyTicket[] } {
  return {
    hold: holds.find(({ event }) => event.id === eventId) ?? null,
    // Nobody is going to an event that is over
    tickets: tickets.filter(({ event, status }) => event.id === eventId && status === 'valid' && !isOver(event.startsAt, Date.parse(now))),
  };
}
