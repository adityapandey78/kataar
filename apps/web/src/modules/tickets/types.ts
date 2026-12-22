import type { TicketLine } from '@/common/types/event';

export interface Ticket extends TicketLine {
  id: string;
  bookingId: string;
  status: 'valid' | 'cancelled';
  ticketType: string;
  event: { id: string; name: string; startsAt: string; venue: string; timezone: string };
}

export interface TicketCode {
  code: string;
  validFrom: string;
  validUntil: string;
}

export interface TicketCodes {
  /** The server's clock when it answered. */
  now: string;
  /** The current code first, then the ones after it. */
  codes: TicketCode[];
}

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
