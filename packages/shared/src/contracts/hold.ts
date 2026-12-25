import type { HoldStatus } from '../constants/hold.ts';

/** What `hold.price_changed` says: nothing is held, because it would cost more than the buyer has seen. */
export interface PriceChange {
  /** To a buyer all that they would pay, booking fee and GST included. To an organizer at their own prices. */
  totalMinor: number;
  currency: string;
  /** The batches these tickets could not be from, of the ticket types that were asked for. `too_few`: there are some, and not enough for all of these. `left`: how many one order can still have. */
  over: { id: string; name: string; because: 'ended' | 'sold_out' | 'too_few'; left: number }[];
}

export interface HoldView {
  id: string;
  eventId: string;
  status: HoldStatus;
  /** The tickets, at the organizer's prices. */
  totalMinor: number;
  /** What the buyer pays on top through Kataar, GST included. */
  bookingFeeMinor: number;
  currency: string;
  seatIds: string[];
  checkoutId: string | null;
  expiresAt: Date;
  seats: { section: string; row: string; number: number }[];
  generalAdmission: { sectionId: string; quantity: number }[];
  /** The server's clock when it answered: a phone's own may be minutes off, and its countdown must not be. */
  now: Date;
}
