import type { EventCategory, PlacesLeft, PublicEventStatus, SectionKind } from '../constants/event.ts';
import type { EventType } from '../constants/event-types.ts';
import type { Language } from '../constants/languages.ts';
import type { Picture } from './media.ts';
import type { OrganizerProfile } from './organizer-profile.ts';
import type { Coordinates, Gate } from './place.ts';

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
  venue: { name: string; city: string | null; timezone: string };
}

export interface ListedEvent extends EventSummary {
  /** What a buyer pays for it in full, booking fee and GST included. */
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

export interface EventSection {
  id: string;
  name: string;
  kind: SectionKind;
  capacity: number;
  /** The way in for this section. Null: any. */
  gateId: string | null;
  ticketType: string;
  /** What a buyer pays in full, in the currency's smallest unit (paise). The organizer's own price is less by the booking fee. */
  priceMinor: number;
  /** The part of it that is Kataar's booking fee, GST included. */
  bookingFeeMinor: number;
  currency: string;
}

export interface EventDetails extends EventSummary {
  /** When people may come in. */
  doorsAt: Date | null;
  description: string | null;
  /** Null: all ages. */
  minAge: number | null;
  languages: Language[];
  terms: string | null;
  venue: EventSummary['venue'] & { address: string | null; coordinates: Coordinates | null; gates: (Gate & { id: string })[] };
  /** Null until the organizer has told us. */
  seller: OrganizerProfile | null;
  maxTicketsPerHold: number;
  /** For all orders of one buyer together. Null: no limit. */
  maxTicketsPerPerson: number | null;
  waitingRoom: boolean;
  /** Whether there is a map of the venue to choose from. */
  hasMap: boolean;
  sections: EventSection[];
  now: Date;
}
