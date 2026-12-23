import type { EventCategory, EventStatus, SectionKind } from '../constants/event.ts';

/** An organizer's own venues, to choose from. */
export interface VenueList {
  venues: {
    id: string;
    name: string;
    city: string | null;
    timezone: string;
    capacity: number;
    sections: { id: string; name: string; kind: SectionKind; capacity: number }[];
  }[];
}

/** An event as its organizer set it up: what creating and changing one answers. */
export interface EventSetup {
  id: string;
  venueId: string;
  name: string;
  description: string | null;
  category: EventCategory;
  startsAt: Date;
  status: EventStatus;
  holdTtlSeconds: number;
  maxTicketsPerHold: number;
  publishedAt: Date | null;
  createdAt: Date;
  /** Differs after every change. Sent back with a change or on publishing, it refuses what was meant for an older state. */
  version: string;
  ticketTypes: { id: string; name: string; priceMinor: number; currency: string; sectionIds: string[] }[];
}
