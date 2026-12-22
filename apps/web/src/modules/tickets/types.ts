import type * as shared from '@kataar/shared';

export type Ticket = shared.Json<shared.TicketView>;
export type TicketCode = shared.Json<shared.TicketCode>;
export type TicketCodes = shared.Json<shared.TicketCodes>;

export interface TicketsScreenProps {
  storeSlug: string;
  tickets: Ticket[];
  /** Offer to add a passkey, for sign-in without a code next time. */
  offerPasskey: boolean;
  onAddPasskey(): void;
}

export interface TicketScreenProps {
  storeSlug: string;
  ticket: Ticket;
  /** The QR code as an SVG path `d` on a `size` x `size` grid of dark modules; null while it loads. */
  qr: { path: string; size: number } | null;
  /** Seconds until the code changes (codes last 30 seconds). */
  changesIn: number;
  error: string | null;
}
