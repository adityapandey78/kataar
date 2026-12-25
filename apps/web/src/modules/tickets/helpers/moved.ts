import { TICKET_STATUS } from '@kataar/shared';
import type { Ticket } from '@/modules/tickets/types';

export type MovedOrder = NonNullable<Ticket['moved']> & {
  bookingId: string;
  tickets: number;
  /** All of its tickets together, for all of its money. Not what was paid to the organizer: that is not here to send back. */
  canReturn: boolean;
};

/** The orders that somebody bought before their event was moved. `tickets` are those of one event. */
export const movedOrders = (tickets: Ticket[], now: number): MovedOrder[] => {
  const standing = tickets.filter(
    ({ status, event }) => status === TICKET_STATUS.VALID && !event.cancelled,
  );
  return [...Map.groupBy(standing, ({ bookingId }) => bookingId)].flatMap(([bookingId, group]) => {
    const { moved } = group[0]!;
    return moved
      ? [
          {
            bookingId,
            tickets: group.length,
            ...moved,
            canReturn: moved.returnBy !== null && now < Date.parse(moved.returnBy),
          },
        ]
      : [];
  });
};
