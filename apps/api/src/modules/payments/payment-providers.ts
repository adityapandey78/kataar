import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { ENV, type Env } from '../../config/env.js';
import type { PaymentProvider, PaymentProviderName } from './payment-provider.js';
import { RazorpayProvider } from './providers/razorpay.js';
import { StripeProvider } from './providers/stripe.js';

/** The payment providers this deployment has credentials for. */
@Injectable()
export class PaymentProviders {
  private readonly enabled = new Map<PaymentProviderName, PaymentProvider>();

  constructor(@Inject(ENV) env: Env) {
    if (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET) {
      this.enabled.set(
        'razorpay',
        new RazorpayProvider({
          apiUrl: env.RAZORPAY_API_URL,
          keyId: env.RAZORPAY_KEY_ID,
          keySecret: env.RAZORPAY_KEY_SECRET,
          webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
        }),
      );
    }
    if (env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET) {
      this.enabled.set(
        'stripe',
        new StripeProvider({ apiUrl: env.STRIPE_API_URL, secretKey: env.STRIPE_SECRET_KEY, webhookSecret: env.STRIPE_WEBHOOK_SECRET }),
      );
    }
  }

  all(): PaymentProvider[] {
    return [...this.enabled.values()];
  }

  /** The provider, if this deployment has credentials for it. */
  find(name: PaymentProviderName): PaymentProvider | undefined {
    return this.enabled.get(name);
  }
}

@Global()
@Module({ providers: [PaymentProviders], exports: [PaymentProviders] })
export class PaymentsModule {}
