import type { SQL } from 'drizzle-orm';
import type { DiscoverFilter } from '@/modules/discover/constants/filters.js';
import type { SearchRecord } from '@/modules/discover/types/domain.js';

export interface EventCapacity {
  id: string;
  orgId: string;
  capacity: number;
}

export type ShownEvent = EventCapacity & { seriesId: string | null };

/** A search that found nothing. */
export type EmptySearch = SearchRecord & { times: number };

export interface SearchReport {
  asked: number;
  foundNothing: number;
  /** What was missing most often. */
  missing: EmptySearch[];
}

/** What was asked for, in parts, because some counts leave one of them out. */
export interface SearchConditions {
  /** Whatever the period and the filters are: on Explore, about the words, and picked by us if only that is wanted. */
  always: SQL | undefined;
  inPeriod: SQL | undefined;
  filters: Record<DiscoverFilter, SQL | undefined>;
}

export interface Figures {
  /** Tickets that buyers got online, paid or free. */
  sold: number;
  /** Of these, whose buyers had been on Explore first. */
  fromExplore: number;
  searches: SearchReport;
  listings: { listed: number; whole: number };
  /** What organizers call an event that fits none of our types. */
  words: { word: string; events: number }[];
}
