import type { EventType } from '../constants/event-types.ts';
import type { EventCategory, EventStatus, SectionKind } from '../constants/event.ts';
import type { Language } from '../constants/languages.ts';
import type { ExploreState } from '../constants/trust.ts';
import type { Picture } from './media.ts';
import type { EventPeople } from './people.ts';
import type { Coordinates, Gate } from './place.ts';
import type { Placement, Stage } from './seat-map.ts';
import type { ShownVideo } from './video.ts';
import type { Visit } from './visit.ts';

/** An organizer's own venues, to choose from. */
export interface VenueList {
  venues: {
    id: string;
    name: string;
    city: string | null;
    /** Null: nobody said. */
    address: string | null;
    timezone: string;
    capacity: number;
    hasMap: boolean;
    sections: { id: string; name: string; kind: SectionKind; capacity: number }[];
  }[];
}

/** One venue with its rows and its map. */
export interface VenueDetails {
  id: string;
  name: string;
  city: string | null;
  timezone: string;
  /** Null: nobody said, and the map is searched for the name instead. */
  address: string | null;
  coordinates: Coordinates | null;
  capacity: number;
  /** Null, like every placement, for a venue without a map. A map may do without a stage. */
  stage: Stage | null;
  createdAt: Date;
  /** Standing sections have no rows. */
  sections: {
    id: string;
    name: string;
    kind: SectionKind;
    capacity: number;
    placement: Placement | null;
    rows: { label: string; seats: number }[];
  }[];
  /** In the order they were given. A section belongs to one gate at most. */
  gates: (Gate & { id: string; sectionIds: string[] })[];
}

/** Where an event stands with Explore, for its organizer. */
export interface ExploreStanding {
  state: ExploreState;
  /** Why it is `taken_off`, or its organizer `not_yet` there, as Kataar wrote it. */
  reason: string | null;
}

/** Tickets of one type that go on sale together. They sell one after the other, and never for less than the one before. */
export interface TicketBatch {
  /** Buyers see it: "Early bird". */
  name: string;
  /** Of the last one: the price of the ticket type. */
  priceMinor: number;
  /** Null: as soon as the one before is over. Otherwise at this time, or when the one before is over if that is later. */
  opensAt: Date | null;
  /** Null: when its tickets are gone. Always null for the last one, which sells the rest. */
  endsAt: Date | null;
  /** How many tickets there are at this price. Null: as many as people buy until it ends. Always null for the last one. */
  quantity: number | null;
}

/** An event as its organizer set it up: what creating and changing one answers. */
export interface EventSetup extends EventPeople, Visit {
  id: string;
  /** Null: it stands alone. Otherwise the id of the first date of its series. */
  seriesId: string | null;
  /** A ticket for all dates of its series. */
  isPass: boolean;
  venueId: string;
  name: string;
  /** Null: we draw one. */
  poster: Picture | null;
  video: ShownVideo | null;
  description: string | null;
  category: EventCategory;
  /** Null: it never said, or none of ours fits. */
  type: EventType | null;
  /** What its organizer calls it when no type fits. Never shown to buyers. */
  suggestedType: string | null;
  /** Null: all ages. */
  minAge: number | null;
  /** Somebody has said that everybody may come. Without that and without an age, nobody said anything. */
  allAges: boolean;
  /** Empty: nobody said, or there are no words in it. */
  languages: Language[];
  /** House rules in the organizer's own words. */
  terms: string | null;
  startsAt: Date;
  /** Null: it does not say. Everywhere it counts, the start stands in (`endOf`). */
  endsAt: Date | null;
  /** A form filled the end in, and nobody has said yet that it is right. */
  endIsGuess: boolean;
  /** When people may come in. */
  doorsAt: Date | null;
  status: EventStatus;
  holdTtlSeconds: number;
  maxTicketsPerHold: number;
  /** For all orders of one buyer together. Null: no limit. */
  maxTicketsPerPerson: number | null;
  /** Null: as soon as it is published. */
  salesOpenAt: Date | null;
  /** Of online sales. Null: when it starts. */
  salesEndAt: Date | null;
  waitingRoom: boolean;
  /** Its organizer wants it on Explore. Whether people find it there: `explore`. */
  onExplore: boolean;
  explore: ExploreStanding;
  /** Why Kataar has stopped its sales. Null: we have not. */
  stoppedBecause: string | null;
  /** When its organizer called it off, for good. It is `closed` too. Null: it goes ahead. */
  cancelledAt: Date | null;
  publishedAt: Date | null;
  createdAt: Date;
  /** Differs after every change. Sent back with a change or on publishing, it refuses what was meant for an older state. */
  version: string;
  ticketTypes: {
    id: string;
    name: string;
    priceMinor: number;
    currency: string;
    sectionIds: string[];
    /** In the order they sell. Empty: all at one price. */
    batches: TicketBatch[];
  }[];
  /** Standing sections that sell fewer places than they have. */
  sectionLimits: { sectionId: string; places: number }[];
}

/** The dates that were added to a series, as drafts. */
export interface AddedDates {
  seriesId: string;
  added: { id: string; startsAt: Date }[];
}
