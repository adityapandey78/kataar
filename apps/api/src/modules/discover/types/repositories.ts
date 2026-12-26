import type { SQL } from 'drizzle-orm';
import type { DiscoverFilter } from '@/modules/discover/constants/filters.js';
import type { DiscoverQueryDto } from '@/modules/discover/dto/discover-query.dto.js';
import type { CursorPosition, RunningPosition } from '@/modules/discover/types/domain.js';
import type { SearchConditions } from '@/modules/discover/types/services.js';

export interface PageRequest {
  query: Pick<DiscoverQueryDto, 'from' | 'sort' | 'perDay' | 'limit'>;
  conditions: SearchConditions;
  /** Null for the first page. */
  lastEvent: CursorPosition | null;
  now: Date;
  /** Dates of a series that another one stands for, if it can. */
  soldOut: string[];
}

export interface ListOrder {
  /** What the list is sorted by, for the cursor. */
  value: SQL<number>;
  /** What comes after the last event of the page before. */
  after: SQL | undefined;
  orderBy: SQL[];
}

export interface DayOptions {
  running: RunningPosition;
  perDay: number | undefined;
}

export interface TypedWords {
  words: string[];
  /** The first of the words that is a city we know. */
  typedCity: string | undefined;
  /** The words without it. */
  otherWords: string[];
  /** The one that was typed, or else the one that is chosen on the page. */
  city: string | undefined;
}

export type UsedFilter = [DiscoverFilter, SQL];
