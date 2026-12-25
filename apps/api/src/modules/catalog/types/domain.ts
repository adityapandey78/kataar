import type {
  EventCategory,
  EventStatus,
  EventType,
  Placement,
  SECTION_KIND,
} from '@kataar/shared';

export interface TicketTypeSpec {
  name: string;
  priceMinor: number;
  currency: string;
  sectionIds: string[];
}

export interface EventSettings {
  holdTtlSeconds: number;
  maxTicketsPerHold: number;
  /** Null: no limit. */
  maxTicketsPerPerson: number | null;
}

export interface SectionLimit {
  sectionId: string;
  places: number;
}

export interface Kind {
  type?: EventType;
  category?: EventCategory;
  suggestedType?: string;
}

export interface EventTimes {
  startsAt: Date;
  /** Null, like the others: it does not say. */
  endsAt: Date | null;
  doorsAt: Date | null;
  salesOpenAt: Date | null;
  salesEndAt: Date | null;
}

export type End = Pick<EventTimes, 'endsAt' | 'startsAt'> & { endIsGuess: boolean };

/** Between them online sales run. */
export interface SalesTimes {
  opensAt: Date;
  endsAt: Date;
}

export type AssertHasDates = (event: {
  seriesId: string | null;
}) => asserts event is { seriesId: string };

/** What a section sells: to those with a pass, and to those of the date that sells the most. */
export interface SharedSection {
  name: string;
  capacity: number;
  ofPasses: number;
  ofDate: number;
}

export interface RowSpec {
  label: string;
  seats: number;
}

export type SectionSpec = { name: string; placement?: Placement | undefined } & (
  | { kind: typeof SECTION_KIND.RESERVED; rows: RowSpec[] }
  | { kind: typeof SECTION_KIND.GENERAL_ADMISSION; capacity: number }
);

export interface PlannedSeat {
  rowLabel: string;
  seatNumber: number;
}

export interface GateSpec {
  name: string;
  sectionIds: string[];
}

export interface Entry {
  id?: string | undefined;
  name: string;
}

/** What is left out moves along with the start. */
export interface NewDate {
  startsAt: Date;
  endsAt?: Date;
  /** Null: not said any more. */
  doorsAt?: Date | null;
}

export type Movable = Pick<EventTimes, 'startsAt'> & {
  status: EventStatus;
  cancelledAt: Date | null;
  stoppedBecause: string | null;
  isPass: boolean;
};
