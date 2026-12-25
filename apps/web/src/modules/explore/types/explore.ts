import type {
  AskedSetting,
  DiscoverSort,
  Discovery,
  DiscoveryCounts,
  EventCategory,
  EventType,
  Json,
  Language,
  OutingLevel,
  Shelves,
  Suggestions,
} from '@kataar/shared';
import type { DayRange } from '@/common/types/helpers';
import type { NamedDays, Price } from '@/modules/explore/constants/filters';

export type Results = Json<Discovery>;

export type Counts = Json<DiscoveryCounts>;

export type ShelvesAnswer = Json<Shelves>;

/** `to`: what it is an answer to, which may be a few letters ago. */
export interface SuggestionsAnswer {
  to: string;
  found: Json<Suggestions>;
}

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
