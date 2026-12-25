import { IsEmail, IsString, Length, Matches, MaxLength, ValidateIf } from 'class-validator';
import {
  GSTIN_PATTERN,
  MAX_ADDRESS,
  MAX_LEGAL_NAME,
  MAX_PHONE,
  type OrganizerProfile,
  PHONE_PATTERN,
} from '@kataar/shared';
import { Trim } from '@/common/validation/trim.js';

export class OrganizerProfileDto implements OrganizerProfile {
  @Trim()
  @IsString()
  @Length(1, MAX_LEGAL_NAME)
  legalName!: string;

  @Trim()
  @IsString()
  @Length(1, MAX_ADDRESS)
  address!: string;

  @Trim()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ValidateIf((body: OrganizerProfileDto) => body.phone !== null)
  @Trim()
  @MaxLength(MAX_PHONE)
  @Matches(PHONE_PATTERN, { message: 'phone must have at least eight digits' })
  phone!: string | null;

  @ValidateIf((body: OrganizerProfileDto) => body.gstin !== null)
  @Matches(GSTIN_PATTERN, { message: 'gstin must be a GSTIN, such as 29ABCDE1234F1Z5' })
  gstin!: string | null;
}
