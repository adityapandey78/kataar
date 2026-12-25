import { Transform } from 'class-transformer';
import { IsIn, IsString, Length, Matches } from 'class-validator';
import {
  ACCOUNT_NUMBER_PATTERN,
  BUSINESS_TYPES,
  type BusinessType,
  IFSC_PATTERN,
  PAN_PATTERN,
} from '@kataar/shared';

const Trimmed = () =>
  Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value));
/** People copy these with spaces, and in small letters. */
const Code = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/\s/g, '').toUpperCase() : value,
  );

export class BankAccountDto {
  @Trimmed()
  @IsString()
  @Length(3, 120)
  holderName!: string;

  @Code()
  @Matches(ACCOUNT_NUMBER_PATTERN, { message: 'accountNumber must be 5 to 20 digits or letters' })
  accountNumber!: string;

  @Code()
  @Matches(IFSC_PATTERN, { message: 'ifsc must look like HDFC0001234' })
  ifsc!: string;
}

export class PayoutAccountDto extends BankAccountDto {
  @Trimmed()
  @IsString()
  @Length(3, 200)
  legalName!: string;

  @IsIn(BUSINESS_TYPES)
  businessType!: BusinessType;

  @Code()
  @Matches(PAN_PATTERN, { message: 'pan must look like ABCDE1234F' })
  pan!: string;
}
