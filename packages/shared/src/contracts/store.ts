import type { EventCategory, PublicEventStatus, SectionKind } from '../constants/event.ts';

export interface EventSummary {
  id: string;
  name: string;
  startsAt: Date;
  status: PublicEventStatus;
  category: EventCategory;
  venue: { name: string; city: string | null; timezone: string };
}

export interface ListedEvent extends EventSummary {
  cheapest: { priceMinor: number; currency: string };
}

export interface StoreHome {
  name: string;
  slug: string;
  events: ListedEvent[];
}

export interface EventSection {
  id: string;
  name: string;
  kind: SectionKind;
  capacity: number;
  ticketType: string;
  /** In the currency's smallest unit (paise). */
  priceMinor: number;
  currency: string;
}

export interface EventDetails extends EventSummary {
  description: string | null;
  maxTicketsPerHold: number;
  /** Null: as soon as it is published. */
  salesOpenAt: Date | null;
  waitingRoom: boolean;
  sections: EventSection[];
}
