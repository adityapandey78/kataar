import { IsOptional, IsString, Length } from 'class-validator';
import { MAX_CITY } from '@kataar/shared';
import { Trim } from '@/common/validation/trim.js';

export class ShelvesQueryDto {
  /** Without one they are for all of India. */
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, MAX_CITY)
  city?: string;
}
