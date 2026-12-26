import type { EventType } from '../constants/event-types.ts';
import type {
  EventCategory,
  PlacesLeft,
  PublicEventStatus,
  SectionKind,
} from '../constants/event.ts';
import type { Language } from '../constants/languages.ts';
import type { OutingLevel } from '../constants/visit.ts';
import type { TicketBatch } from './catalog.ts';
import type { Picture } from './media.ts';
import type { OrganizerProfile } from './organizer-profile.ts';
import type { EventPeople } from './people.ts';
import type { Coordinates, Gate } from './place.ts';
import type { ShownGreeting, ShownVideo } from './video.ts';
import type { Visit } from './visit.ts';

export interface EventSummary {
  id: string;
  name: string;
  /** Null: we draw one. */
  poster: Picture | null;
  startsAt: Date;
  endsAt: Date | null;
  /** Closed as well once online sales have ended. */
  status: PublicEventStatus;
  category: EventCategory;
  type: EventType | null;
  /** Null once sales are open. */
  salesOpenAt: Date | null;
  /** When the next batch opens. Null: something is on sale, or nothing has been yet. */
  nextTicketsAt: Date | null;
  venue: { name: string; city: string | null; timezone: string };
}

export interface OtherDates {
  id: string;
  /** Other days on which there are places, or once nothing is left, other days at all. */
  dates: number;
  /** Other times of the same day, only when there is no other day. */
  times: number;
}

export interface ListedEvent extends EventSummary {
  level: OutingLevel | null;
  /** Null: all ages. */
  minAge: number | null;
  /** Null: it is no part of a series. A list has one card for all dates of one. */
  series: OtherDates | null;
  /** What a buyer pays in full, booking fee and GST included, for what is on sale now. While nothing is, for what comes next. */
  cheapest: { priceMinor: number; currency: string };
  /** A word and not a number: it may be half a minute old, and how much was sold is the organizer's business. */
  left: PlacesLeft;
}

export interface StoreHome {
  name: string;
  slug: string;
  events: ListedEvent[];
  /** What runs already is written differently, and a page drawn on our server must say the same in the browser. */
  now: Date;
}

export interface SeriesDate {
  id: string;
  startsAt: Date;
  endsAt: Date | null;
  status: PublicEventStatus;
  /** Its organizer has called this date off. It is `closed` too. */
  cancelled: boolean;
  /** Null once sales are open. */
  salesOpenAt: Date | null;
  left: PlacesLeft;
}

/** Only those still to come, the next one first. */
export interface SeriesDates {
  id: string;
  dates: SeriesDate[];
  passes: (SeriesDate & { name: string; cheapest: ListedEvent['cheapest'] })[];
  now: Date;
}

export interface EventSection {
  id: string;
  name: string;
  kind: SectionKind;
  capacity: number;
  /** The way in for this section. Null: any. */
  gateId: string | null;
  ticketTypeId: string;
  ticketType: string;
  /** What a buyer pays in full, in the currency's smallest unit (paise), for the batch that is on sale now or comes next. The organizer's own price is less by the booking fee. */
  priceMinor: number;
  bookingFeeMinor: number;
  currency: string;
}

/** `priceMinor` is the full price, as in a section. */
export interface SaleBatch extends TicketBatch {
  id: string;
  ticketTypeId: string;
  bookingFeeMinor: number;
  /** Tickets can still come back, when somebody who holds some does not pay. */
  soldOut: boolean;
}

export interface EventDetails extends EventSummary, EventPeople, Visit {
  seriesId: string | null;
  isPass: boolean;
  endIsGuess: boolean;
  /** Kataar has stopped its sales, for whatever reason: strangers are not told. It is `closed` too. */
  stopped: boolean;
  /** Its organizer has called it off, and everybody gets their money back. It is `closed` too. */
  cancelled: boolean;
  doorsAt: Date | null;
  description: string | null;
  /** Only the event's own page has it: a list would be made of moving pictures. */
  video: ShownVideo | null;
  greetings: ShownGreeting[];
  /** Null: all ages. */
  minAge: number | null;
  languages: Language[];
  terms: string | null;
  venue: EventSummary['venue'] & {
    address: string | null;
    coordinates: Coordinates | null;
    gates: (Gate & { id: string })[];
  };
  seller: OrganizerProfile | null;
  maxTicketsPerHold: number;
  /** For all orders of one buyer together. Null: no limit. */
  maxTicketsPerPerson: number | null;
  waitingRoom: boolean;
  hasMap: boolean;
  sections: EventSection[];
  /** Of every ticket type that has some, in the order they sell. `currentBatch` says which one is on sale. */
  batches: SaleBatch[];
  now: Date;
}
