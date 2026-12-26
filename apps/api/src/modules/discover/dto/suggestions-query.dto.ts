import { IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { MAX_CITY, MAX_SEARCH } from '@kataar/shared';
import { Trim } from '@/common/validation/trim.js';

export class SuggestionsQueryDto {
  /** Without anything it is what to try. */
  @Trim()
  @IsString()
  @MaxLength(MAX_SEARCH)
  q = '';

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, MAX_CITY)
  city?: string;
}
