import { IsEmail, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { MAX_BUYER_NAME, PAID_BY_OPTIONS, type PaidBy } from '@kataar/shared';
import { Trim } from '@/common/validation/trim.js';

/** Of whoever stands at the box office. All of it can be left out. */
export class ConfirmHoldDto {
  @IsOptional()
  @IsIn(PAID_BY_OPTIONS)
  paidBy?: PaidBy | null;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(MAX_BUYER_NAME)
  buyerName?: string | null;

  /** Their ticket goes there, and what they have to hear about the event. */
  @IsOptional()
  @Trim()
  @IsEmail()
  @MaxLength(254)
  buyerEmail?: string | null;
}
