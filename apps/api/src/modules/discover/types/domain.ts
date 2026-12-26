import type { ListingPart, ShelfName } from '@kataar/shared';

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
