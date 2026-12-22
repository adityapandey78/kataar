import { Global, Module } from '@nestjs/common';
import { PaymentProviders } from '@/modules/payments/services/payment-providers.js';

@Global()
@Module({ providers: [PaymentProviders], exports: [PaymentProviders] })
export class PaymentsModule {}
