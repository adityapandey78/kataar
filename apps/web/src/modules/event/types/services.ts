import type { Json, PaidBy, TillView } from '@kataar/shared';

export interface SectionSeats {
  firstIndex: number;
  seatIds: string[];
}

export interface HoldRequest extends DoorRequest {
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
  expectedTotalMinor: number;
}
