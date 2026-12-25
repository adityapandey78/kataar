import type { Json, PaidBy, TillView } from '@kataar/shared';

export interface SectionSeats {
  firstIndex: number;
  seatIds: string[];
}

export interface HoldRequest {
  seatIds: string[];
  generalAdmission: { sectionId: string; quantity: number }[];
  /** What their page says that all of it costs. Nothing is held when it is more by now. */
  expectedTotalMinor: number;
  /** They had been on Explore before. Only counted. */
  fromExplore?: boolean;
}

export interface DoorHold {
  id: string;
  expiresAt: string;
  totalMinor: number;
  currency: string;
}

export interface Sale {
  paidBy: PaidBy;
  buyerName: string;
  buyerEmail: string | null;
}

export type Till = Json<TillView>;

export interface DoorRequest {
  seatIds: string[];
  generalAdmission: { sectionId: string; quantity: number }[];
  /** What the seller has read, and said to whoever stands there. Nothing is held when it is more by now. */
  expectedTotalMinor: number;
}
