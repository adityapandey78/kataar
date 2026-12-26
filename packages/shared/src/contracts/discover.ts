import type { EventType } from '../constants/event-types.ts';
import type { EventCategory } from '../constants/event.ts';
import { type ListingPart, SHELF_MISS, type ShelfName } from '../constants/explore.ts';
import type { Language } from '../constants/languages.ts';
import type { AskedSetting } from '../constants/visit.ts';
import type { Picture } from './media.ts';
import type { ListedEvent } from './store.ts';

export interface DiscoveredEvent extends ListedEvent {
  store: { name: string; slug: string };
  /** 'YYYY-MM-DD' of every date to come of a series. Only in lists of festivals, which draw them. */
  dates?: string[];
}

export interface DiscoveryCounts {
  total: number;
  /** A city we know stands under our name for it. A place outside our list that was asked for is here also with 0 events, if anything at all is on there. */
  cities: { name: string; events: number }[];
  /** What else there is, whatever category was asked for. The fullest first. An event of two categories counts in both. */
  categories: { category: EventCategory; events: number }[];
  types: { type: EventType; events: number }[];
  /** Whatever language was asked for. The fullest first. An event in two languages counts in both, and one that names none in none. */
  languages: { language: Language; events: number }[];
  /** Whatever setting was asked for. One that is both counts in both, and one of which nobody can tell in none. */
  settings: { setting: AskedSetting; events: number }[];
  forChildren: number;
  /** 'YYYY-MM' in India, the soonest first, whatever days were asked for. Only for festivals, and only when there are enough to stand by month. One over two months counts in both. */
  months: { month: string; events: number }[];
  /** Whatever price was asked for. Null without an event. */
  prices: { lowestMinor: number; highestMinor: number } | null;
}

export interface DiscoveredDay {
  /** 'YYYY-MM-DD' in India. Null for what runs already when the list begins. */
  day: string | null;
  /** So many of the page's events, after those of the days before it. A day can go on on the next page. */
  shown: number;
  /** How many match on that day, also when `perDay` leaves some out. */
  events: number;
}

export interface Discovery {
  events: DiscoveredEvent[];
  counts: DiscoveryCounts | null;
  /** The days of `events`, in the same order. Null when they do not stand by date. */
  days: DiscoveredDay[] | null;
  nextCursor: string | null;
  now: Date;
}

/** By the rules that `/explore/how` tells everybody. A shelf that would be too short is not there. No event stands on two of them. */
export interface Shelves {
  /** What begins on Saturday and on Sunday, a few of each. `events` is how many there are in all, and what runs over the weekend counts too. */
  weekend: { days: { day: string; events: DiscoveredEvent[] }[]; events: number } | null;
  /** Chosen by a person, never for money. What is over, sold out or off Explore leaves by itself. */
  picked: DiscoveredEvent[];
  /** Has a ticket for ₹500 or less, with the booking fee. */
  affordable: DiscoveredEvent[];
  forChildren: DiscoveredEvent[];
  nextWeekend: DiscoveredEvent[];
  /** Went on sale in the last seven days. */
  fresh: DiscoveredEvent[];
  festivals: DiscoveredEvent[];
  outdoors: DiscoveredEvent[];
  /** The one that most events of the city name, after English and Hindi. Null for all of India. */
  inLanguage: { language: Language; events: DiscoveredEvent[] } | null;
  elsewhere: DiscoveredEvent[];
  now: Date;
}

export type ShelfMiss =
  | { why: typeof SHELF_MISS.FEW_EVENTS; events: number }
  | { why: typeof SHELF_MISS.SOLD_OUT }
  | { why: typeof SHELF_MISS.MISSING; parts: ListingPart[] }
  | { why: typeof SHELF_MISS.YOURS; events: { id: string; name: string }[] }
  | { why: typeof SHELF_MISS.FULL; events: number }
  | { why: typeof SHELF_MISS.SHORT };

export interface ShelfPlace {
  shelf: ShelfName;
  /** Null: it stands there. */
  miss: ShelfMiss | null;
}

export interface ExplorePlace {
  /** By our name for it. Null: its venue names none. */
  city: string | null;
  /** The shelf on the city's page that it stands on, or comes closest to. Null: it fits no shelf at the moment. */
  top: ShelfPlace | null;
}

export interface ExploreAnswer {
  /** Null while Explore does not show it. */
  place: ExplorePlace | null;
}

export interface OnSaleGroup {
  city: string | null;
  category: EventCategory;
  type: EventType | null;
  events: number;
  outings: number;
}

export interface OnSaleOverview {
  groups: OnSaleGroup[];
  events: { store: string; id: string }[];
}

/** The closest first, three of each at most. */
export interface Suggestions {
  /** Where the kinds are counted: the city that was typed, or else the one that was chosen. By our name for it. */
  city: string | null;
  /** Without a type it is the whole category. Known words are here also when nothing of the kind is on. */
  kinds: { category: EventCategory; type: EventType | null; events: number }[];
  cities: { name: string; events: number }[];
  events: {
    id: string;
    name: string;
    poster: Picture | null;
    startsAt: Date;
    venue: { city: string | null; timezone: string };
    store: { slug: string };
  }[];
  stores: { name: string; slug: string; events: number }[];
  /** They have no page of their own, so the name is what to search for. */
  performers: { name: string; events: number }[];
}
