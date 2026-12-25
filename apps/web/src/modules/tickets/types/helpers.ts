import type { Ticket } from '@/modules/tickets/types/tickets';

export type MovedOrder = NonNullable<Ticket['moved']> & {
  bookingId: string;
  tickets: number;
  /** All of its tickets together, for all of its money. Not what was paid to the organizer: that is not here to send back. */
  canReturn: boolean;
};
