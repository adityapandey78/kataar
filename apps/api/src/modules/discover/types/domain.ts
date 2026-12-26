import type { EventCategory, EventType, Language, ListingPart, ShelfName } from '@kataar/shared';
import type { ELSEWHERE } from '@/modules/discover/constants/shelves.js';

export interface ComingDate {
  id: string;
  seriesId: string | null;
  startsAt: Date;
  /** 'YYYY-MM-DD' at its venue. */
  day: string;
  hasPlaces: boolean;
}

export interface CursorPosition {
  /** Of the first page. All pages of a list are ordered as at that moment. */
  now: Date;
  /** What the list is sorted by: a price in the smallest unit, or a moment in milliseconds. */
  value: number;
  startsAt: Date;
  id: string;
}

export interface RunningPosition {
  startedBefore: Date;
  /** They stand among the others as if they started at this moment. */
  standAt: Date;
}

export interface SearchTerm {
  /** Only letters and digits, and a space within the name of a city or state. */
  text: string;
  /** In lower case. */
  places: string[];
  types: EventType[];
  categories: EventCategory[];
}

export interface Kind {
  category: EventCategory;
  /** Null: all of the category. */
  type: EventType | null;
}

export interface SearchRecord {
  words: string;
  city: string;
  kind: string;
}

export interface SearchQuery {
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

export interface KindCount<Name> {
  kind: Name;
  events: number;
  /** How many of them a list of outings shows. */
  outings: number;
}

/** A series counts once. */
export interface ChoiceCounts {
  total: number;
  /** As organizers wrote it, so one city can be here in several ways. */
  byCity: { city: string; events: number }[];
  byCategory: KindCount<EventCategory>[];
  byType: KindCount<EventType>[];
  byLanguage: { language: Language; events: number }[];
  visits: { indoors: number; outdoors: number; forChildren: number };
  /** Without the booking fee. Null when nothing is found. */
  prices: { lowestMinor: number | null; highestMinor: number | null };
}

/** What `/explore/how` says decides who stands on a shelf. When a rule changes here, that page changes on the same day. */
export interface Candidate {
  id: string;
  seriesId: string | null;
  orgId: string;
  startsAt: Date;
  hasPlaces: boolean;
  isComplete: boolean;
}

export interface Shelf<T> {
  maxEvents: number;
  requireComplete: boolean;
  /** Of each city, or each day, only so many. */
  parts?: { partOf: (event: T) => string; maxEvents: number }[];
}

export interface ShelfToFill<T> extends Shelf<T> {
  events: T[];
}

/** One event can be one of several shelves. */
export interface ShelfCandidate extends Candidate {
  shelf: ShelfName | typeof ELSEWHERE;
  venue: { city: string | null };
}

export interface ShelvesToFill<T> {
  /** On Explore in this place. */
  total: number;
  isAllOfIndia: boolean;
  candidates: T[];
}

export interface ShelvedEvent {
  id: string;
  series: { id: string } | null;
  name: string;
  startsAt: Date;
  store: { slug: string };
}

export interface EventOnExplore {
  event: Omit<ShelvedEvent, 'series'> & { seriesId: string | null };
  isOfWeekend: boolean;
  isNew: boolean;
  hasPlaces: boolean;
  missing: ListingPart[];
  eventsInCity: number;
  shelves: Record<ShelfName, ShelvedEvent[]>;
}
