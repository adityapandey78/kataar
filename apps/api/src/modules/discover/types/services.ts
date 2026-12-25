import type { SQL } from 'drizzle-orm';
import type { DiscoverFilter } from '@/modules/discover/constants/filters.js';
import type { SearchKept } from '@/modules/discover/types/domain.js';

export interface Kept {
  until: number;
  answer: Promise<unknown>;
}

export interface House {
  id: string;
  orgId: string;
  capacity: number;
}

export type Shown = House & { seriesId: string | null; startsAt: Date };

export interface SearchReport {
  asked: number;
  foundNothing: number;
  /** What was missing most often. */
  missing: (SearchKept & { times: number })[];
}

/** What was asked for, in parts, because every choice is counted without itself. */
export type Asked = Record<'others' | DiscoverFilter, SQL | undefined>;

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
