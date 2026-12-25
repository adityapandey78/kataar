import {
  type AskedSetting,
  type DiscoverSort,
  type Discovery,
  type DiscoveryCounts,
  type EventCategory,
  type EventType,
  type Json,
  type Language,
  type OutingLevel,
  type Shelves,
  type Suggestions,
  type ValueOf,
  valuesOf,
} from '@kataar/shared';
import type { DayRange } from '@/common/helpers/calendar';

export type Results = Json<Discovery>;
export type Counts = Json<DiscoveryCounts>;
export type ShelvesAnswer = Json<Shelves>;

/** `to`: what it is an answer to, which may be a few letters ago. */
export interface SuggestionsAnswer {
  to: string;
  found: Json<Suggestions>;
}

export const NAMED_DAY = {
  TODAY: 'today',
  TOMORROW: 'tomorrow',
  WEEKEND: 'weekend',
  NEXT_WEEKEND: 'next-weekend',
  WEEK: 'week',
} as const;
export type NamedDays = ValueOf<typeof NAMED_DAY>;
export const NAMED_DAYS = valuesOf(NAMED_DAY);

export const PRICE = {
  FREE: 'free',
  UP_TO_500: '500',
  UP_TO_1000: '1000',
  UP_TO_2500: '2500',
} as const;
export type Price = ValueOf<typeof PRICE>;
export const PRICES = valuesOf(PRICE);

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
