import type { BatchChange, BatchTimes, PriceChange, TicketBatch } from '@kataar/shared';

export interface BatchSchedule {
  /** Null: as soon as the one before is over. */
  opensAt: Date | null;
  /** Null for the last one. */
  endsAt: Date | null;
  /** Since when its tickets are gone. Null while there are some. */
  fullAt: Date | null;
}

export interface Batch extends BatchSchedule {
  id: string;
  name: string;
  priceMinor: number;
  /** Null: no number. Always null for the last one. */
  quantity: number | null;
  soldOut: boolean;
  /** Some of its tickets are in holds that ran out and were not given back yet. */
  hasLapsed: boolean;
  /** It is full, and some of its tickets are only held. */
  isHeld: boolean;
}

export type SkippedBatch = PriceChange['over'][number];

export interface SoldBatch extends BatchTimes {
  isTaken: boolean;
  /** Somebody has it from online, and not only from the door. */
  hasBuyers: boolean;
}

export type ChangeableBatch = TicketBatch & { mayChange: BatchChange };

export interface BucketAvailability {
  bucketId: string;
  remaining: number;
}

export interface BucketAllocation {
  bucketId: string;
  quantity: number;
}

export interface BuyerRecord {
  /** Bought and not given back. */
  tickets: number;
  boughtInTurn: boolean;
  /**
   * How often they lately (`unpaidSince`) held tickets and did not buy them. Letting them go counts like letting the time run out, or
   * whoever let go a second before that and held them again could keep them for ever.
   */
  unpaid: number;
}

/** Moments as they are in the table, or as numbers, as the gate is told them. */
export interface SalesEnd {
  startsAt: Date | number;
  /** Null: when the event starts. */
  salesEndAt?: Date | number | null;
}

export interface GeneralAdmissionLine {
  sectionId: string;
  quantity: number;
}

export interface HoldRequestInput {
  seatIds?: string[];
  generalAdmission?: GeneralAdmissionLine[];
}

export interface NormalizedHoldRequest {
  /** Sorted, so every transaction locks seat rows in the same order. */
  seatIds: string[];
  /** By section id, for the same reason: two buyers who name the same sections in opposite order would stop each other. */
  generalAdmission: GeneralAdmissionLine[];
  totalTickets: number;
}

export interface PriceLine {
  priceMinor: number;
  currency: string;
  quantity: number;
}

export interface TypeLine extends PriceLine {
  ticketTypeId: string;
}

/** A time in which at least one ticket type is on sale. In milliseconds: the first can begin before all time, and the last has no end. */
export interface SalesWindow {
  from: number;
  to: number;
}

export interface CountedBatch extends BatchSchedule {
  /** Somebody holds tickets of it, which can come back. Asked only of one that is full. */
  isHeld: boolean;
}

export interface Opening {
  /** Null: since the event is on sale. */
  at: Date | null;
  /** Nobody can have bought before it. */
  isFirst: boolean;
}
