import { IsIn } from 'class-validator';
import { PAYMENT_PROVIDER_NAMES, type PaymentProviderName } from '../../../common/constants/payments.js';

export class StartCheckoutDto {
  @IsIn(PAYMENT_PROVIDER_NAMES)
  provider!: PaymentProviderName;
}
