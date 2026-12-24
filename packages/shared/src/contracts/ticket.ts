export interface TicketView {
  id: string;
  bookingId: string;
  status: 'valid' | 'cancelled';
  ticketType: string;
  section: string;
  /** Null for standing places. */
  seat: { row: string; number: number } | null;
  event: { id: string; name: string; startsAt: Date; endsAt: Date | null; doorsAt: Date | null; venue: string; timezone: string };
}

export interface TicketCode {
  code: string;
  validFrom: Date;
  validUntil: Date;
}

export interface TicketCodes {
  /** The server's clock when it answered: a phone whose clock is off still shows the code that is current there. */
  now: Date;
  /** The current code first, then the ones after it. */
  codes: TicketCode[];
}
