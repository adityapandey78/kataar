import { IsIn } from 'class-validator';
import { PAYMENT_PROVIDER_NAMES, type PaymentProviderName } from '../../payments/payment-provider.js';

export class StartCheckoutDto {
  @IsIn(PAYMENT_PROVIDER_NAMES)
  provider!: PaymentProviderName;
}
