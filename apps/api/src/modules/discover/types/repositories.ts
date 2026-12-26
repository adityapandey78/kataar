import type { SQL } from 'drizzle-orm';
import type { DiscoverFilter } from '@/modules/discover/constants/filters.js';
import type { DiscoverQueryDto } from '@/modules/discover/dto/discover-query.dto.js';
import type {
  CursorPosition,
  RunningPosition,
  ShelfCandidate,
} from '@/modules/discover/types/domain.js';
import type { SearchConditions } from '@/modules/discover/types/services.js';

export interface PageRequest {
  query: Pick<DiscoverQueryDto, 'from' | 'sort' | 'perDay' | 'limit'>;
  conditions: SearchConditions;
  lastEvent: CursorPosition | null;
  now: Date;
  /** Dates of a series that another one stands for, if it can. */
  soldOut: string[];
}

export interface ListOrder {
  value: SQL<number>;
  after: SQL | undefined;
  orderBy: SQL[];
}

export interface DayOptions {
  running: RunningPosition;
  perDay: number | undefined;
}

export interface TypedWords {
  words: string[];
  typedCity: string | undefined;
  otherWords: string[];
  city: string | undefined;
}

export type UsedFilter = [DiscoverFilter, SQL];

/** A shelf can have several, such as one for each day of the weekend: an early Saturday would leave no candidates for Sunday. */
export interface ShelfList {
  shelf: ShelfCandidate['shelf'];
  fits: SQL;
}

export interface CandidateOptions {
  now: Date;
  soldOut: string[];
  limitCities: boolean;
}
