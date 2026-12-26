import type { EventType } from '../constants/event-types.ts';
import type { EventCategory } from '../constants/event.ts';
import type { ShelfName } from '../constants/explore.ts';
import type { Language } from '../constants/languages.ts';
import type { ELSEWHERE } from '../constants/shelves.ts';
import type { Suggestions } from '../contracts/discover.ts';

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

export interface ShelvesToCompose<T, Card> extends ShelvesToFill<T> {
  /** The one that most events of the city name. Null: no shelf for it. */
  language: Language | null;
  /** What is on over the weekend, also what stands on no shelf. */
  weekendTotal: number;
  toCards: (candidates: T[]) => Card[];
}

export interface TypedWords {
  words: string[];
  typedCity: string | undefined;
  otherWords: string[];
  city: string | undefined;
}

export type KindSuggestions = Pick<Suggestions, 'city' | 'kinds' | 'cities'>;

/** What bears the name that is being typed. */
export interface NamedSuggestions<Event> extends Pick<Suggestions, 'performers' | 'stores'> {
  events: Event[];
}
