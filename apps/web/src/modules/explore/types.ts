import type { DayRange } from '@/common/helpers/calendar';
import type {
  AskedSetting,
  Discovery,
  DiscoveryCounts,
  DiscoverSort,
  EventCategory,
  EventType,
  Json,
  Language,
  OutingLevel,
  Shelves,
  Suggestions,
} from '@kataar/shared';

export type Results = Json<Discovery>;
export type Counts = Json<DiscoveryCounts>;
export type ShelvesAnswer = Json<Shelves>;

/** `to`: what it is an answer to, which may be a few letters ago. */
export interface SuggestionsAnswer {
  to: string;
  found: Json<Suggestions>;
}

export const NAMED_DAYS = ['today', 'tomorrow', 'weekend', 'next-weekend', 'week'] as const;
export type NamedDays = (typeof NAMED_DAYS)[number];

export const PRICES = ['free', '500', '1000', '2500'] as const;
export type Price = (typeof PRICES)[number];

export interface Filters {
  q: string;
  /** Null as well when a type says more. */
  category: EventCategory | null;
  type: EventType | null;
  city: string | null;
  when: NamedDays | DayRange | null;
  price: Price | null;
  language: Language | null;
  setting: AskedSetting | null;
  forChildren: boolean;
  /** Only outings have one. */
  level: OutingLevel | null;
  /** By a person at Kataar. */
  picked: boolean;
  sort: DiscoverSort;
}
