import { IsEmail, IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { MAX_REPORT_DETAILS, REPORT_REASONS, type ReportReason } from '@kataar/shared';
import { Trim } from '@/common/validation/trim.js';

export class ReportEventDto {
  @IsIn(REPORT_REASONS)
  reason!: ReportReason;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, MAX_REPORT_DETAILS)
  details?: string;

  /** Left out: they want no answer. */
  @IsOptional()
  @Trim()
  @IsEmail()
  @MaxLength(254)
  email?: string;
}
