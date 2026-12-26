import type {
  EventCategory,
  EventPeople,
  EventSetup,
  EventStatus,
  EventType,
  Placement,
  SECTION_KIND,
  Visit,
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

export interface EventKind {
  type?: EventType;
  category?: EventCategory;
  suggestedType?: string;
}

export interface EventTimes {
  startsAt: Date;
  /** Null, here and below: nobody has said. */
  endsAt: Date | null;
  doorsAt: Date | null;
  salesOpenAt: Date | null;
  salesEndAt: Date | null;
}

export type EventEnd = Pick<EventTimes, 'endsAt' | 'startsAt'> & { endIsGuess: boolean };

/** When online sales run. */
export interface SalesTimes {
  opensAt: Date;
  endsAt: Date;
}

export type AssertIsInSeries = (event: {
  seriesId: string | null;
}) => asserts event is { seriesId: string };

/** What a section sells: to those with a pass, and to those of the date that sells the most. */
export interface SharedSection {
  name: string;
  capacity: number;
  placesForPasses: number;
  placesForDate: number;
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

export interface NamedEntry {
  id?: string | undefined;
  name: string;
}

export interface PersonOnEvent {
  eventId: string;
  id: string;
  name: string;
}

/** What is left out moves along with the start. */
export interface NewDate {
  startsAt: Date;
  endsAt?: Date;
  /** Null: not said any more. */
  doorsAt?: Date | null;
}

export type MovableEvent = Pick<EventTimes, 'startsAt'> & {
  status: EventStatus;
  cancelledAt: Date | null;
  stoppedBecause: string | null;
  isPass: boolean;
};

/** What an event may have or not. */
export interface VersionedDetails extends Pick<EventSetup, 'sectionLimits' | 'video'> {
  people: EventPeople;
  visit: Visit;
}
