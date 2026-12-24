import type { EventCategory } from '../constants/event.ts';
import type { ListedEvent } from './store.ts';

/** An event on sale, and the store that sells it. */
export interface DiscoveredEvent extends ListedEvent {
  store: { name: string; slug: string };
}

export interface DiscoveryCounts {
  /** How many match, on all pages together. */
  total: number;
  /** Where the same is on, whatever city was asked for. The fullest first, and a city we know under our name for it. A place outside our list that was asked for is here also with 0 events, if anything at all is on there. */
  cities: { name: string; events: number }[];
  /** What else there is, whatever category was asked for. The fullest first. An event of two categories counts in both. */
  categories: { category: EventCategory; events: number }[];
}

export interface Discovery {
  events: DiscoveredEvent[];
  /** Only with the first page: the next ones are of the same list. */
  counts: DiscoveryCounts | null;
  nextCursor: string | null;
  now: Date;
}
