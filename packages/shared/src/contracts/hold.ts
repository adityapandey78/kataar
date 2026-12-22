import type { HoldStatus } from '../constants/hold.ts';

export interface HoldView {
  id: string;
  eventId: string;
  status: HoldStatus;
  totalMinor: number;
  currency: string;
  seatIds: string[];
  checkoutId: string | null;
  expiresAt: Date;
  seats: { section: string; row: string; number: number }[];
  generalAdmission: { sectionId: string; quantity: number }[];
  /** The server's clock when it answered: a phone's own may be minutes off, and its countdown must not be. */
  now: Date;
}
