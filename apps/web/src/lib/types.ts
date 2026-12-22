// What the API's store routes answer (apps/api/src/modules/store), as JSON: dates are ISO strings.

export interface EventSummary {
  id: string;
  name: string;
  startsAt: string;
  status: 'on_sale' | 'closed';
  venue: { name: string; timezone: string };
}

export interface ListedEvent extends EventSummary {
  cheapest: { priceMinor: number; currency: string };
}

export interface Store {
  name: string;
  slug: string;
  events: ListedEvent[];
}

export interface EventSection {
  id: string;
  name: string;
  kind: 'reserved' | 'general_admission';
  capacity: number;
  ticketType: string;
  /** In the currency's smallest unit (paise). */
  priceMinor: number;
  currency: string;
}

export interface EventDetails extends EventSummary {
  maxTicketsPerHold: number;
  sections: EventSection[];
}

export interface SeatMapRow {
  label: string;
  /** The seat index of the row's first seat; the rest follow it. */
  firstIndex: number;
  seats: number;
}

/** Where a section sits on the venue map, in seat widths; y grows downward. See the API's catalog/domain/seat-layout.ts. */
export interface Placement {
  /** The middle of the front row. */
  x: number;
  y: number;
  /** Clockwise degrees; at 0 the section faces up the map. */
  rotation: number;
  /** Rows bend around a point this far in front of the first row. */
  curveRadius?: number;
  /** The size of a standing section. */
  width?: number;
  depth?: number;
}

export interface Stage {
  label: string;
  shape: 'rectangle' | 'ellipse';
  /** The centre. */
  x: number;
  y: number;
  width: number;
  depth: number;
}

export interface SeatMap {
  seatCount: number;
  stage: Stage | null;
  /** Standing sections have no rows. `placement` is null for every section when the venue has no map. */
  sections: { id: string; rows: SeatMapRow[]; placement: Placement | null }[];
}

export interface TicketLine {
  section: string;
  /** Null for standing places. */
  seat: { row: string; number: number } | null;
}

export interface Hold {
  id: string;
  eventId: string;
  status: 'active' | 'confirmed' | 'released' | 'expired';
  totalMinor: number;
  currency: string;
  checkoutId: string | null;
  expiresAt: string;
  seats: { section: string; row: string; number: number }[];
  generalAdmission: { sectionId: string; quantity: number }[];
  /** The server's clock when it answered. */
  now: string;
}

export type CheckoutStatus = 'opening' | 'awaiting_payment' | 'completed' | 'refunding' | 'refunded' | 'failed' | 'expired';

export interface Checkout {
  id: string;
  holdId: string;
  status: CheckoutStatus;
  amountMinor: number;
  currency: string;
  clientParams: Record<string, string> | null;
  failureReason: string | null;
  expiresAt: string;
}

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
