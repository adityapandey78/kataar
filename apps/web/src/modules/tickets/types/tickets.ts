import type * as shared from '@kataar/shared';

export type Ticket = shared.Json<shared.TicketView>;

export type TicketCode = shared.Json<shared.TicketCode>;

export type TicketCodes = shared.Json<shared.TicketCodes>;

export interface TicketScreenProps {
  storeSlug: string;
  ticket: Ticket;
  /** All tickets of the same order, this one too. */
  order: Ticket[];
  now: number;
  onReturned(): Promise<unknown>;
  /** The event is over, so there is no gate any more to show a code at. */
  over: boolean;
  /** The QR code as an SVG path `d` on a `size` x `size` grid of dark modules; null while it loads. */
  qr: { path: string; size: number } | null;
  /** Seconds until the code changes (codes last 30 seconds). */
  changesIn: number;
  error: string | null;
}
