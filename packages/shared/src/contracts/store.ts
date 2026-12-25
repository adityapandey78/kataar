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
  /** Null: it does not say. */
  endsAt: Date | null;
  /** Closed as well once online sales have ended. */
  status: PublicEventStatus;
  category: EventCategory;
  /** Null: it never said. */
  type: EventType | null;
  /** Null once sales are open. */
  salesOpenAt: Date | null;
  /** When the next batch opens. Null: something is on sale, or nothing has been yet. */
  nextTicketsAt: Date | null;
  venue: { name: string; city: string | null; timezone: string };
}

/** What else one could go to in the series of a card. All zero for its last date. */
export interface OtherDates {
  /** Of the series. */
  id: string;
  /** Other days on which there are places, or once nothing is left, other days at all. */
  dates: number;
  /** Other times of the same day, only when there is no other day. */
  times: number;
}

export interface ListedEvent extends EventSummary {
  /** Only of an outing. Null: nobody said. */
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

/** One date of a series, to choose from. */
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

/** The dates of a series that are still to come, the next one first. */
export interface SeriesDates {
  id: string;
  dates: SeriesDate[];
  /** Tickets for all of them at once. */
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
  /** The part of it that is Kataar's booking fee, GST included. */
  bookingFeeMinor: number;
  currency: string;
}

/** A batch as buyers see it, also before it opens and once it is over. `priceMinor` is the full price, as in a section. */
export interface SaleBatch extends TicketBatch {
  id: string;
  ticketTypeId: string;
  /** The part of `priceMinor` that is Kataar's booking fee, GST included. */
  bookingFeeMinor: number;
  /** Tickets can still come back, when somebody who holds some does not pay. */
  soldOut: boolean;
}

export interface EventDetails extends EventSummary, EventPeople, Visit {
  /** Null: it stands alone. */
  seriesId: string | null;
  /** A ticket for all dates of its series. */
  isPass: boolean;
  /** `endsAt` was filled in, and nobody has said yet that it is right. */
  endIsGuess: boolean;
  /** Kataar has stopped its sales, for whatever reason: strangers are not told. It is `closed` too. */
  stopped: boolean;
  /** Its organizer has called it off, and everybody gets their money back. It is `closed` too. */
  cancelled: boolean;
  /** When people may come in. */
  doorsAt: Date | null;
  description: string | null;
  /** Only the event's own page has it: a list would be made of moving pictures. */
  video: ShownVideo | null;
  /** From performers, those that the organizer has said yes to. */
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
  /** Null until the organizer has told us. */
  seller: OrganizerProfile | null;
  maxTicketsPerHold: number;
  /** For all orders of one buyer together. Null: no limit. */
  maxTicketsPerPerson: number | null;
  waitingRoom: boolean;
  /** Whether there is a map of the venue to choose from. */
  hasMap: boolean;
  sections: EventSection[];
  /** Of every ticket type that has some, in the order they sell. `currentBatch` says which one is on sale. */
  batches: SaleBatch[];
  now: Date;
}
