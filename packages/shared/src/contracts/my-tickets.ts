import type { RefundReason, RefundStatus } from '../constants/checkout.ts';
import type { TicketView } from './ticket.ts';

interface StoreName {
  name: string;
  slug: string;
}

/** Everything one person has bought or is buying, in every store. */
export interface MyTickets {
  now: Date;
  holds: {
    id: string;
    store: StoreName;
    event: TicketView['event'];
    tickets: number;
    totalMinor: number;
    bookingFeeMinor: number;
    currency: string;
    heldAt: Date;
    expiresAt: Date;
  }[];
  tickets: (TicketView & { store: StoreName })[];
  refunds: {
    id: string;
    store: StoreName;
    event: TicketView['event'];
    reason: RefundReason;
    status: RefundStatus;
    amountMinor: number;
    currency: string;
    createdAt: Date;
    updatedAt: Date;
  }[];
}
