import { IsEmail, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { MAX_BUYER_NAME, PAID_BY_OPTIONS, type PaidBy } from '@kataar/shared';
import { Trim } from '@/common/validation/trim.js';

export class ConfirmHoldDto {
  @IsOptional()
  @IsIn(PAID_BY_OPTIONS)
  paidBy?: PaidBy | null;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(MAX_BUYER_NAME)
  buyerName?: string | null;

  @IsOptional()
  @Trim()
  @IsEmail()
  @MaxLength(254)
  buyerEmail?: string | null;
}
