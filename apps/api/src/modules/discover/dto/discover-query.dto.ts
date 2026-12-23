import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import { DISCOVER_SORTS, type DiscoverSort, EVENT_CATEGORIES, type EventCategory, MAX_CITY, MAX_SEARCH } from '@kataar/shared';
import { IsMoment } from '@/common/validation/is-moment.js';
import { Trim } from '@/common/validation/trim.js';

export class DiscoverQueryDto {
  /** Part of the name of an event, a venue, a city or an organizer. */
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, MAX_SEARCH)
  q?: string;

  @IsOptional()
  @IsIn(EVENT_CATEGORIES)
  category?: EventCategory;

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

  @IsOptional()
  @IsIn(DISCOVER_SORTS)
  sort: DiscoverSort = 'soonest';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 24;

  /** The id of the last event already seen. */
  @IsOptional()
  @IsUUID()
  cursor?: string;
}
