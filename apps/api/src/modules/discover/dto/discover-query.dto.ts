import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import {
  ASKED_SETTINGS,
  type AskedSetting,
  DISCOVER_SORT,
  DISCOVER_SORTS,
  type DiscoverSort,
  EVENT_CATEGORIES,
  EVENT_TYPES,
  type EventCategory,
  type EventType,
  type Language,
  LANGUAGES,
  MAX_CITY,
  MAX_SEARCH,
  OUTING_LEVELS,
  type OutingLevel,
  QUERY_FLAG,
} from '@kataar/shared';
import { IsMoment } from '@/common/validation/is-moment.js';
import { Trim } from '@/common/validation/trim.js';

const MAX_CURSOR = 120;

export class DiscoverQueryDto {
  /** Every word must be found: in the name of the event, its venue, city or organizer, or in what kind of event it is. */
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, MAX_SEARCH)
  q?: string;

  @IsOptional()
  @IsIn(EVENT_CATEGORIES)
  category?: EventCategory;

  @IsOptional()
  @IsIn(EVENT_TYPES)
  type?: EventType;

  /** By any name of the city or of a suburb. */
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, MAX_CITY)
  city?: string;

  /** Starts at this moment or later. */
  @IsOptional()
  @IsMoment()
  from?: string;

  /** Starts before this moment. */
  @IsOptional()
  @IsMoment()
  to?: string;

  /** The cheapest ticket costs at most this, in the currency's smallest unit. 0 finds free events. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  maxPriceMinor?: number;

  /** Spoken or sung there. */
  @IsOptional()
  @IsIn(LANGUAGES)
  language?: Language;

  /** One that is both is found by either. */
  @IsOptional()
  @IsIn(ASKED_SETTINGS)
  setting?: AskedSetting;

  @IsOptional()
  @IsIn([QUERY_FLAG.TRUE])
  forChildren?: typeof QUERY_FLAG.TRUE;

  /** How hard an outing is. Nothing else is found by it. */
  @IsOptional()
  @IsIn(OUTING_LEVELS)
  level?: OutingLevel;

  /** What a person at Kataar chose. */
  @IsOptional()
  @IsIn([QUERY_FLAG.TRUE])
  picked?: typeof QUERY_FLAG.TRUE;

  /** Of each day, the first so many. Only for a list by date. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  perDay?: number;

  @IsOptional()
  @IsIn(DISCOVER_SORTS)
  sort: DiscoverSort = DISCOVER_SORT.SOONEST;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 24;

  /** The `nextCursor` of the page before, for the same question. */
  @IsOptional()
  @IsString()
  @Length(1, MAX_CURSOR)
  cursor?: string;
}
