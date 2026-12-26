import type { SQL } from 'drizzle-orm';
import type { DiscoverFilter } from '@/modules/discover/constants/filters.js';
import type { SearchRecord } from '@/modules/discover/types/domain.js';

export interface EventCapacity {
  id: string;
  orgId: string;
  capacity: number;
}

export type ShownEvent = EventCapacity & { seriesId: string | null };

export type EmptySearch = SearchRecord & { times: number };

export interface SearchReport {
  asked: number;
  foundNothing: number;
  missing: EmptySearch[];
}

export interface SearchConditions {
  /** Applies whatever the period and the filters are. */
  always: SQL | undefined;
  inPeriod: SQL | undefined;
  filters: Record<DiscoverFilter, SQL | undefined>;
}

export interface Figures {
  /** Bought online, paid or free. */
  sold: number;
  fromExplore: number;
  searches: SearchReport;
  listings: { listed: number; whole: number };
  words: { word: string; events: number }[];
}
