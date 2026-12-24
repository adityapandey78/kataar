import { IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { MAX_CITY, MAX_SEARCH } from '@kataar/shared';
import { Trim } from '@/common/validation/trim.js';

export class SuggestionsQueryDto {
  /** What was typed so far. Without anything it is what to try. */
  @Trim()
  @IsString()
  @MaxLength(MAX_SEARCH)
  q = '';

  /** The city that is chosen, by any of its names. */
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, MAX_CITY)
  city?: string;
}
