import type { EventCategory } from '../constants/event.ts';
import type { EventType } from '../constants/event-types.ts';
import type { Picture } from './media.ts';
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

/** Events on sale of one kind in one place, which is written as its organizers write it. */
export interface OnSaleGroup {
  city: string | null;
  category: EventCategory;
  type: EventType | null;
  events: number;
}

/** Everything on sale, for whoever has to know all addresses. */
export interface OnSaleOverview {
  groups: OnSaleGroup[];
  /** `store` is its address. */
  events: { store: string; id: string }[];
}

/** What somebody may mean who is still typing. The closest first, three of each at most. */
export interface Suggestions {
  /** Where the kinds are counted: the city that was typed, or else the one that was chosen. By our name for it. */
  city: string | null;
  /** Without a type it is the whole category. Known words are here also when nothing of the kind is on. */
  kinds: { category: EventCategory; type: EventType | null; events: number }[];
  cities: { name: string; events: number }[];
  events: { id: string; name: string; poster: Picture | null; startsAt: Date; venue: { city: string | null; timezone: string }; store: { slug: string } }[];
  stores: { name: string; slug: string; events: number }[];
}
