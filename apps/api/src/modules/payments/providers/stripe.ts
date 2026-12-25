import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { PAYMENT_PROVIDER, REFUND_STATUS } from '@kataar/shared';
import { PAYMENT_EVENT_KIND } from '@/common/constants/payments.js';
import {
  STRIPE_EVENT,
  STRIPE_REFUND_STATUS,
  STRIPE_SIGNATURE_PART,
} from '@/modules/payments/constants/stripe.js';
import {
  callProvider,
  type CapturedPaymentPage,
  type CreatePaymentRequest,
  InvalidWebhookError,
  LIST_PAGE_SIZE,
  type PaymentEvent,
  type PaymentProvider,
  PaymentProviderError,
  type ProviderPayment,
  type ProviderRefund,
  readResponse,
  type RefundRequest,
  signaturesMatch,
  singleHeader,
  type WebhookHeaders,
  webhookJson,
} from '@/modules/payments/providers/payment-provider.js';

export interface StripeConfig {
  apiUrl: string;
  secretKey: string;
  webhookSecret: string;
}

/** Stripe refuses signatures older (or newer) than this, so a captured delivery cannot be replayed later. */
const SIGNATURE_TOLERANCE_SECONDS = 300;

const paymentIntent = z.object({ id: z.string(), client_secret: z.string() });
const refund = z.object({ id: z.string(), status: z.string() });
const event = z.object({ type: z.string(), data: z.object({ object: z.unknown() }) });
const succeededIntent = z.object({
  id: z.string(),
  amount_received: z.number().int(),
  currency: z.string(),
});
const succeededEvents = z.object({
  data: z.array(z.object({ id: z.string(), data: z.object({ object: succeededIntent }) })),
  has_more: z.boolean(),
});
const failedIntent = z.object({
  id: z.string(),
  last_payment_error: z.object({ message: z.string().optional() }).nullish(),
});
const refundObject = z.object({
  id: z.string(),
  payment_intent: z.string(),
  status: z.string(),
  metadata: z.record(z.string(), z.string()).optional(),
});

/** Stripe: PaymentIntents for international cards and wallets, timestamped HMAC-signed webhooks. */
export class StripeProvider implements PaymentProvider {
  readonly name = 'stripe';

  constructor(private readonly config: StripeConfig) {}

  async createPayment(request: CreatePaymentRequest): Promise<ProviderPayment> {
    const created = readResponse(
      PAYMENT_PROVIDER.STRIPE,
      paymentIntent,
      await this.call('/v1/payment_intents', `checkout_${request.checkoutId}`, {
        amount: String(request.amountMinor),
        currency: request.currency.toLowerCase(),
        'automatic_payment_methods[enabled]': 'true',
        'metadata[kataar_checkout_id]': request.checkoutId,
      }),
    );
    return { providerOrderRef: created.id, clientParams: { clientSecret: created.client_secret } };
  }

  async refund(request: RefundRequest): Promise<ProviderRefund> {
    const created = readResponse(
      PAYMENT_PROVIDER.STRIPE,
      refund,
      await this.call('/v1/refunds', `refund_${request.refundRef}`, {
        payment_intent: request.providerPaymentId,
        amount: String(request.amountMinor),
        'metadata[kataar_refund_id]': request.refundRef,
      }),
    );
    switch (created.status) {
      case STRIPE_REFUND_STATUS.SUCCEEDED:
        return { providerRefundId: created.id, status: REFUND_STATUS.SUCCEEDED };
      case STRIPE_REFUND_STATUS.FAILED:
      case STRIPE_REFUND_STATUS.CANCELED:
        throw new PaymentProviderError(
          PAYMENT_PROVIDER.STRIPE,
          undefined,
          false,
          `Stripe refund ${created.id} ${created.status}`,
        );
      default:
        return { providerRefundId: created.id, status: REFUND_STATUS.PENDING };
    }
  }

  /**
   * Lists `payment_intent.succeeded` events, which Stripe keeps for 30 days and times by payment, not by when the
   * PaymentIntent was opened: a buyer may pay days after opening it.
   */
  async listCapturedPayments(
    from: Date,
    to: Date,
    cursor: string | null,
  ): Promise<CapturedPaymentPage> {
    const query = new URLSearchParams({
      type: 'payment_intent.succeeded',
      'created[gte]': String(Math.floor(from.getTime() / 1000)),
      'created[lt]': String(Math.ceil(to.getTime() / 1000)),
      limit: String(LIST_PAGE_SIZE),
      ...(cursor && { starting_after: cursor }),
    });
    const page = readResponse(
      PAYMENT_PROVIDER.STRIPE,
      succeededEvents,
      await callProvider(PAYMENT_PROVIDER.STRIPE, {
        baseURL: this.config.apiUrl,
        url: `/v1/events?${query}`,
        headers: { authorization: `Bearer ${this.config.secretKey}` },
      }),
    );
    return {
      payments: page.data.map(({ data: { object: intent } }) => ({
        providerOrderRef: intent.id,
        providerPaymentId: intent.id,
        amountMinor: intent.amount_received,
        currency: intent.currency.toUpperCase(),
      })),
      nextCursor: page.has_more ? (page.data.at(-1)?.id ?? null) : null,
    };
  }

  parseWebhook(rawBody: Buffer, headers: WebhookHeaders, now: Date): PaymentEvent | null {
    this.verifySignature(rawBody, singleHeader(headers, 'stripe-signature'), now);

    const parsed = event.safeParse(webhookJson(rawBody));
    if (!parsed.success) {
      throw new InvalidWebhookError('Stripe webhook is not an event');
    }
    const { type, data } = parsed.data;

    switch (type) {
      case STRIPE_EVENT.PAYMENT_SUCCEEDED: {
        const intent = this.readEvent(succeededIntent, data.object);
        return {
          kind: PAYMENT_EVENT_KIND.PAYMENT_CAPTURED,
          providerOrderRef: intent.id,
          providerPaymentId: intent.id,
          amountMinor: intent.amount_received,
          currency: intent.currency.toUpperCase(),
        };
      }
      case STRIPE_EVENT.PAYMENT_FAILED: {
        const intent = this.readEvent(failedIntent, data.object);
        const reason = intent.last_payment_error?.message ?? 'Payment failed';
        return {
          kind: PAYMENT_EVENT_KIND.PAYMENT_FAILED,
          providerOrderRef: intent.id,
          providerPaymentId: intent.id,
          reason,
        };
      }
      case STRIPE_EVENT.REFUND_CREATED:
      case STRIPE_EVENT.REFUND_UPDATED:
      case STRIPE_EVENT.REFUND_FAILED:
        return this.refundEvent(this.readEvent(refundObject, data.object));
      default:
        return null;
    }
  }

  /** `Stripe-Signature: t=<unix seconds>,v1=<hex>[,v1=<hex>...]`, signed over `"<t>.<raw body>"`. */
  private verifySignature(rawBody: Buffer, header: string | undefined, now: Date): void {
    const pairs = (header ?? '').split(',').map((pair) => pair.split('='));
    const timestamp = Number(pairs.find(([key]) => key === STRIPE_SIGNATURE_PART.TIME)?.[1]);
    const signatures = pairs
      .filter(([key]) => key === STRIPE_SIGNATURE_PART.SIGNATURE)
      .map(([, value]) => value ?? '');
    if (!Number.isInteger(timestamp) || signatures.length === 0) {
      throw new InvalidWebhookError('Stripe signature header is malformed');
    }
    if (Math.abs(now.getTime() / 1000 - timestamp) > SIGNATURE_TOLERANCE_SECONDS) {
      throw new InvalidWebhookError('Stripe signature is outside the allowed time window');
    }

    const expected = createHmac('sha256', this.config.webhookSecret)
      .update(`${timestamp}.`)
      .update(rawBody)
      .digest('hex');
    if (!signatures.some((signature) => signaturesMatch(expected, signature))) {
      throw new InvalidWebhookError('Stripe signature does not match');
    }
  }

  private refundEvent(refundEvent: z.infer<typeof refundObject>): PaymentEvent | null {
    const common = {
      providerPaymentId: refundEvent.payment_intent,
      providerRefundId: refundEvent.id,
      refundRef: refundEvent.metadata?.kataar_refund_id ?? null,
    };
    switch (refundEvent.status) {
      case STRIPE_REFUND_STATUS.SUCCEEDED:
        return { kind: PAYMENT_EVENT_KIND.REFUND_SUCCEEDED, ...common };
      case STRIPE_REFUND_STATUS.FAILED:
      case STRIPE_REFUND_STATUS.CANCELED:
        return { kind: PAYMENT_EVENT_KIND.REFUND_FAILED, ...common };
      default:
        return null;
    }
  }

  private call(
    path: string,
    idempotencyKey: string,
    form: Record<string, string>,
  ): Promise<unknown> {
    return callProvider(PAYMENT_PROVIDER.STRIPE, {
      method: 'POST',
      baseURL: this.config.apiUrl,
      url: path,
      // Stripe returns the first response for a repeated key, so a retried call never creates twice.
      headers: {
        authorization: `Bearer ${this.config.secretKey}`,
        'idempotency-key': idempotencyKey,
      },
      // Sent as a form, which is what Stripe reads
      data: new URLSearchParams(form),
    });
  }

  private readEvent<T>(schema: z.ZodType<T>, object: unknown): T {
    const parsed = schema.safeParse(object);
    if (!parsed.success) {
      throw new InvalidWebhookError('Stripe event object has an unexpected shape');
    }
    return parsed.data;
  }
}
