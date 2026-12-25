import type { EventCategory, EventType, ListingPart, ShelfName } from '@kataar/shared';

/** A coming date of a series. */
export interface ComingDate {
  id: string;
  seriesId: string | null;
  startsAt: Date;
  /** 'YYYY-MM-DD' at its venue. */
  day: string;
  hasPlaces: boolean;
}

/** The last event of a page, by everything that puts it in its place. */
export interface CursorPosition {
  /** Of the first page. All pages of a list are ordered as at that moment. */
  now: Date;
  /** What the list is sorted by: a price in the smallest unit, or a moment in milliseconds. */
  value: number;
  startsAt: Date;
  id: string;
}

/** One thing that an event must have to be found: the text itself in one of its names, or what the text means. */
export interface SearchTerm {
  /** Only letters and digits, and a space within the name of a city or state. */
  text: string;
  /** What the event's city can be called, in small letters. */
  places: string[];
  types: EventType[];
  categories: EventCategory[];
}

export interface Kind {
  category: EventCategory;
  /** Null: all of the category. */
  type: EventType | null;
}

/** What a search was for, as far as we write it down. */
export interface SearchKept {
  words: string;
  city: string;
  kind: string;
}

export interface Asked {
  q?: string;
  city?: string;
  category?: string;
  type?: string;
  from?: string;
  to?: string;
  maxPriceMinor?: number;
  language?: string;
  setting?: string;
  forChildren?: string;
  level?: string;
}

/** What `/explore/how` says decides who stands on a shelf. When a rule changes here, that page changes on the same day. */
export interface Candidate {
  id: string;
  /** One of its dates stands for all of them. */
  seriesId: string | null;
  orgId: string;
  startsAt: Date;
  /** Sold out is of no use to anybody who is looking for something to do. */
  hasPlaces: boolean;
  /** Poster, description and address are there, so that people know what they are going to. */
  isComplete: boolean;
}

export interface Shelf<T> {
  most: number;
  /** There is enough to choose from, so what is not complete stays away. Else it stands behind the others. */
  choosy: boolean;
  /** Parts of a shelf, such as its days, of which each holds only so many. */
  parts?: { of(event: T): string; most: number };
}

export interface Listed {
  id: string;
  /** Whichever of its dates stands there. */
  series: { id: string } | null;
  name: string;
  startsAt: Date;
  store: { slug: string };
}

export interface Seen {
  event: Omit<Listed, 'series'> & { seriesId: string | null };
  /** Begins on the weekend that the shelf is about. */
  isOfWeekend: boolean;
  /** Went on sale lately enough for "New on Kataar". */
  isNew: boolean;
  hasPlaces: boolean;
  missing: ListingPart[];
  /** On sale where the event is. */
  eventsThere: number;
  /** As people see them right now. */
  shelves: Record<ShelfName, Listed[]>;
}
