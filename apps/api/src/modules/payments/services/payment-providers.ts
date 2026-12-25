import { Inject, Injectable } from '@nestjs/common';
import { PAYMENT_PROVIDER, type PaymentProviderName } from '@kataar/shared';
import { ENV, type Env } from '@/config/env.js';
import type { PaymentProvider } from '@/modules/payments/providers/payment-provider.js';
import { RazorpayRoute } from '@/modules/payments/providers/razorpay-route.js';
import { RazorpayProvider } from '@/modules/payments/providers/razorpay.js';
import { StripeProvider } from '@/modules/payments/providers/stripe.js';

/** The payment providers this deployment has credentials for. */
@Injectable()
export class PaymentProviders {
  private readonly enabled = new Map<PaymentProviderName, PaymentProvider>();

  /** Pays organizers. Null without Razorpay's credentials. */
  readonly route: RazorpayRoute | null = null;

  constructor(@Inject(ENV) env: Env) {
    if (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET) {
      const credentials = {
        apiUrl: env.RAZORPAY_API_URL,
        keyId: env.RAZORPAY_KEY_ID,
        keySecret: env.RAZORPAY_KEY_SECRET,
      };
      this.enabled.set(
        PAYMENT_PROVIDER.RAZORPAY,
        new RazorpayProvider({ ...credentials, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET }),
      );
      this.route = new RazorpayRoute(credentials);
    }
    if (env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET) {
      this.enabled.set(
        PAYMENT_PROVIDER.STRIPE,
        new StripeProvider({
          apiUrl: env.STRIPE_API_URL,
          secretKey: env.STRIPE_SECRET_KEY,
          webhookSecret: env.STRIPE_WEBHOOK_SECRET,
        }),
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
