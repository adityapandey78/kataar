import type { EventCategory } from '../constants/event.ts';
import type { EventType } from '../constants/event-types.ts';
import type { Language } from '../constants/languages.ts';
import type { AskedSetting } from '../constants/visit.ts';
import type { ListingPoint } from '../helpers/listing-check.ts';
import type { Picture } from './media.ts';
import type { ListedEvent } from './store.ts';

/** An event on sale, and the store that sells it. */
export interface DiscoveredEvent extends ListedEvent {
  store: { name: string; slug: string };
  /** 'YYYY-MM-DD' of every date to come of a series. Only in lists of festivals, which draw them. */
  dates?: string[];
}

export interface DiscoveryCounts {
  /** How many match, on all pages together. */
  total: number;
  /** Where the same is on, whatever city was asked for. The fullest first, and a city we know under our name for it. A place outside our list that was asked for is here also with 0 events, if anything at all is on there. */
  cities: { name: string; events: number }[];
  /** What else there is, whatever category was asked for. The fullest first. An event of two categories counts in both. */
  categories: { category: EventCategory; events: number }[];
  /** Whatever category or type was asked for. The fullest first. */
  types: { type: EventType; events: number }[];
  /** Whatever language was asked for. The fullest first. An event in two languages counts in both, and one that names none in none. */
  languages: { language: Language; events: number }[];
  /** Whatever setting was asked for. One that is both counts in both, and one of which nobody can tell in none. */
  settings: { setting: AskedSetting; events: number }[];
  /** Made for children, whether that was asked for or not. */
  forChildren: number;
  /** 'YYYY-MM' in India, the soonest first, whatever days were asked for. Only for festivals, and only when there are enough to stand by month. One over two months counts in both. */
  months: { month: string; events: number }[];
  /** What the cheapest tickets cost, whatever price was asked for. Null without an event. */
  prices: { lowestMinor: number; highestMinor: number } | null;
}

/** Events of one day that stand together. */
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
  /** Only with the first page: the next ones are of the same list. */
  counts: DiscoveryCounts | null;
  /** The days of `events`, in the same order. Null when they do not stand by date. */
  days: DiscoveredDay[] | null;
  nextCursor: string | null;
  now: Date;
}

/** A few events for the top of a page, by the rules that `/explore/how` tells everybody. A shelf that would be too short is not there. */
export interface Shelves {
  /** What begins on Saturday and on Sunday, a few of each. `events` is how many there are in all, and what runs over the weekend counts too. */
  weekend: { days: { day: string; events: DiscoveredEvent[] }[]; events: number } | null;
  /** Chosen by a person at Kataar, never for money. What is over, sold out or off Explore leaves by itself. */
  picked: DiscoveredEvent[];
  /** Went on sale in the last seven days, and does not stand above. */
  fresh: DiscoveredEvent[];
  /** Of other cities, for one that has only a few. */
  elsewhere: DiscoveredEvent[];
  now: Date;
}

/** The shelves of a city. Nothing reaches "picked" by itself. */
export type ShelfName = 'weekend' | 'picked' | 'fresh';

/** What a shelf asks of an event where there is enough to choose from. */
export type ListingPart = Extract<ListingPoint, 'poster' | 'about' | 'address'>;

/** Why an event is not on a shelf that it fits. */
export type ShelfMiss =
  /** Its city has too few for any shelf. */
  | { why: 'few_events'; events: number }
  | { why: 'sold_out' }
  | { why: 'missing'; parts: ListingPart[] }
  /** One organizer has two places at most, and these have them. */
  | { why: 'yours'; events: { id: string; name: string }[] }
  /** So many that start earlier. */
  | { why: 'full'; events: number }
  /** Too few would stand on it, so it is not there. */
  | { why: 'short' };

export interface ShelfPlace {
  shelf: ShelfName;
  /** Null: it stands there. */
  miss: ShelfMiss | null;
}

/** Where people find an event on Explore, for its organizer. */
export interface ExplorePlace {
  /** By our name for it. Null: its venue names none. */
  city: string | null;
  /** At the top of the city's page. Null: it fits no shelf at the moment. */
  top: ShelfPlace | null;
}

export interface ExploreAnswer {
  /** Null while Explore does not show it. */
  place: ExplorePlace | null;
}

/** Events on sale of one kind in one place, which is written as its organizers write it. */
export interface OnSaleGroup {
  city: string | null;
  category: EventCategory;
  type: EventType | null;
  events: number;
  /** As many of them stand in a list of outings. */
  outings: number;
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
  events: {
    id: string;
    name: string;
    poster: Picture | null;
    startsAt: Date;
    venue: { city: string | null; timezone: string };
    store: { slug: string };
  }[];
  stores: { name: string; slug: string; events: number }[];
  /** Who is on stage. They have no page of their own, so the name is what to search for. */
  performers: { name: string; events: number }[];
}
