import type { bookings } from '@/common/db/schema/index.js';
import type { AuditActor } from '@/common/types/audit.js';
import type { PlaceHoldDto } from '@/modules/inventory/dto/place-hold.dto.js';
import type { SkippedBatch, TypeLine } from '@/modules/inventory/types/domain.js';

export interface WantedHold {
  orgId: string;
  eventId: string;
  /** Null for an organizer, who sells at the door. */
  buyerId: string | null;
  input: PlaceHoldDto;
  /** When the gate let the buyer in. Null for whoever did not wait. */
  admittedAt: Date | null;
}

export interface HoldAttempt extends WantedHold {
  now: Date;
  /** Tickets in holds that ran out were taken back already, as far as that worked. */
  isLastTry: boolean;
}

/** What is asked for of each ticket type, at the price of its batch, and the batches it could not be from. */
export interface PricedLines {
  lines: TypeLine[];
  skippedBatches: SkippedBatch[];
}

export interface TicketTypeOfEvent {
  orgId: string;
  eventId: string;
  ticketTypeId: string;
}

export interface SalesMoment {
  salesOpenAt: Date | null;
  now: Date;
}

/** What somebody at the box office said about the buyer. */
export type BoxOfficeSale = Required<
  Pick<typeof bookings.$inferSelect, 'paidBy' | 'buyerName' | 'buyerEmail'>
>;

/** Of a hold that becomes a booking. */
export interface Confirmation {
  orgId: string;
  holdId: string;
  actor: AuditActor;
  /** Null when no payment through Kataar stands behind it. */
  checkoutId: string | null;
  boxOffice?: BoxOfficeSale;
}

export interface ChangesSinceHold {
  eventId: string;
  holdId: string;
  stopped: boolean;
  /** The latest move of the event since the hold was placed. */
  moveId: string | null;
  /** Then the dates it is for may have changed too. */
  isPass: boolean;
}

export interface WantedTickets {
  quantity: number;
  now: Date;
  isBuyer: boolean;
  /** Tickets in holds that ran out were taken back already, as far as that worked. */
  isLastTry: boolean;
}
