import { createHmac } from 'node:crypto';
import { getUnixTime } from 'date-fns';
import { z } from 'zod';
import { HTTP_METHOD, MINUTE_MS, PAYMENT_PROVIDER, REFUND_STATUS, SECOND_MS } from '@kataar/shared';
import { PAYMENT_EVENT_KIND } from '@/common/constants/payments.js';
import {
  STRIPE_EVENT,
  STRIPE_REFUND_STATUS,
  STRIPE_SIGNATURE_PART,
} from '@/modules/payments/constants/stripe.js';
import {
  callProvider,
  finalError,
  InvalidWebhookError,
  isSameSignature,
  LIST_PAGE_SIZE,
  parseWebhookJson,
  readResponse,
  readSingleHeader,
} from '@/modules/payments/providers/payment-provider.js';
import type {
  CapturedPayment,
  CapturedPaymentPage,
  CreatePaymentRequest,
  PaymentEvent,
  PaymentProvider,
  ProviderPayment,
  ProviderRefund,
  RefundEvent,
  RefundRequest,
  StripeConfig,
  WebhookHeaders,
} from '@/modules/payments/types/providers.js';

/** Stripe refuses signatures older (or newer) than this, so a captured delivery cannot be replayed later. */
const SIGNATURE_TOLERANCE_MS = 5 * MINUTE_MS;

const createdIntentSchema = z.object({ id: z.string(), client_secret: z.string() });
const createdRefundSchema = z.object({ id: z.string(), status: z.string() });
const eventSchema = z.object({ type: z.string(), data: z.object({ object: z.unknown() }) });
const succeededIntentSchema = z.object({
  id: z.string(),
  amount_received: z.number().int(),
  currency: z.string(),
});
const succeededEventsSchema = z.object({
  data: z.array(z.object({ id: z.string(), data: z.object({ object: succeededIntentSchema }) })),
  has_more: z.boolean(),
});
const failedIntentSchema = z.object({
  id: z.string(),
  last_payment_error: z.object({ message: z.string().optional() }).nullish(),
});
const webhookRefundSchema = z.object({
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
    const intent = await this.post(createdIntentSchema, {
      path: '/v1/payment_intents',
      idempotencyKey: `checkout_${request.checkoutId}`,
      form: {
        amount: String(request.amountMinor),
        currency: request.currency.toLowerCase(),
        'automatic_payment_methods[enabled]': 'true',
        'metadata[kataar_checkout_id]': request.checkoutId,
      },
    });
    return { providerOrderRef: intent.id, clientParams: { clientSecret: intent.client_secret } };
  }

  async refund(request: RefundRequest): Promise<ProviderRefund> {
    const { id, status } = await this.post(createdRefundSchema, {
      path: '/v1/refunds',
      idempotencyKey: `refund_${request.refundRef}`,
      form: {
        payment_intent: request.providerPaymentId,
        amount: String(request.amountMinor),
        'metadata[kataar_refund_id]': request.refundRef,
      },
    });
    switch (status) {
      case STRIPE_REFUND_STATUS.SUCCEEDED:
        return { providerRefundId: id, status: REFUND_STATUS.SUCCEEDED };
      case STRIPE_REFUND_STATUS.FAILED:
      case STRIPE_REFUND_STATUS.CANCELED:
        throw finalError(PAYMENT_PROVIDER.STRIPE, `Stripe refund ${id} ${status}`);
      default:
        return { providerRefundId: id, status: REFUND_STATUS.PENDING };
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
      type: STRIPE_EVENT.PAYMENT_SUCCEEDED,
      'created[gte]': String(getUnixTime(from)),
      // Rounded up, so that the second `to` falls into is not left out
      'created[lt]': String(Math.ceil(to.getTime() / SECOND_MS)),
      limit: String(LIST_PAGE_SIZE),
      ...(cursor && { starting_after: cursor }),
    });
    const answer = await callProvider(PAYMENT_PROVIDER.STRIPE, {
      baseURL: this.config.apiUrl,
      url: `/v1/events?${query}`,
      headers: { authorization: `Bearer ${this.config.secretKey}` },
    });
    const page = readResponse(PAYMENT_PROVIDER.STRIPE, succeededEventsSchema, answer);
    const lastEventId = page.data.at(-1)?.id ?? null;
    return {
      payments: page.data.map(({ data }) => toCapturedPayment(data.object)),
      nextCursor: page.has_more ? lastEventId : null,
    };
  }

  parseWebhook(rawBody: Buffer, headers: WebhookHeaders, now: Date): PaymentEvent | null {
    this.verifySignature(rawBody, readSingleHeader(headers, 'stripe-signature'), now);

    const parsed = eventSchema.safeParse(parseWebhookJson(rawBody));
    if (!parsed.success) {
      throw new InvalidWebhookError('Stripe webhook is not an event');
    }
    const { type, data } = parsed.data;
    switch (type) {
      case STRIPE_EVENT.PAYMENT_SUCCEEDED:
        return {
          kind: PAYMENT_EVENT_KIND.PAYMENT_CAPTURED,
          ...toCapturedPayment(readEventObject(succeededIntentSchema, data.object)),
        };
      case STRIPE_EVENT.PAYMENT_FAILED: {
        const intent = readEventObject(failedIntentSchema, data.object);
        return {
          kind: PAYMENT_EVENT_KIND.PAYMENT_FAILED,
          providerOrderRef: intent.id,
          providerPaymentId: intent.id,
          reason: intent.last_payment_error?.message ?? 'Payment failed',
        };
      }
      case STRIPE_EVENT.REFUND_CREATED:
      case STRIPE_EVENT.REFUND_UPDATED:
      case STRIPE_EVENT.REFUND_FAILED:
        return toRefundEvent(readEventObject(webhookRefundSchema, data.object));
      default:
        return null;
    }
  }

  /** `Stripe-Signature: t=<unix seconds>,v1=<hex>[,v1=<hex>...]`, signed over `"<t>.<raw body>"`. */
  private verifySignature(rawBody: Buffer, header: string | undefined, now: Date): void {
    const parts = (header ?? '').split(',').map((part) => part.split('='));
    const timestamp = Number(parts.find(([key]) => key === STRIPE_SIGNATURE_PART.TIME)?.[1]);
    const signatures = parts
      .filter(([key]) => key === STRIPE_SIGNATURE_PART.SIGNATURE)
      .map(([, value]) => value ?? '');
    if (!Number.isInteger(timestamp) || signatures.length === 0) {
      throw new InvalidWebhookError('Stripe signature header is malformed');
    }
    if (Math.abs(now.getTime() - timestamp * SECOND_MS) > SIGNATURE_TOLERANCE_MS) {
      throw new InvalidWebhookError('Stripe signature is outside the allowed time window');
    }

    const expected = createHmac('sha256', this.config.webhookSecret)
      .update(`${timestamp}.`)
      .update(rawBody)
      .digest('hex');
    if (!signatures.some((signature) => isSameSignature(expected, signature))) {
      throw new InvalidWebhookError('Stripe signature does not match');
    }
  }

  private async post<T>(
    schema: z.ZodType<T>,
    {
      path,
      idempotencyKey,
      form,
    }: { path: string; idempotencyKey: string; form: Record<string, string> },
  ): Promise<T> {
    const answer = await callProvider(PAYMENT_PROVIDER.STRIPE, {
      method: HTTP_METHOD.POST,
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
    return readResponse(PAYMENT_PROVIDER.STRIPE, schema, answer);
  }
}

const readEventObject = <T>(schema: z.ZodType<T>, object: unknown): T => {
  const parsed = schema.safeParse(object);
  if (!parsed.success) {
    throw new InvalidWebhookError('Stripe event object has an unexpected shape');
  }
  return parsed.data;
};

const toCapturedPayment = (intent: z.infer<typeof succeededIntentSchema>): CapturedPayment => ({
  providerOrderRef: intent.id,
  providerPaymentId: intent.id,
  amountMinor: intent.amount_received,
  currency: intent.currency.toUpperCase(),
});

/** Null while the refund is on its way. */
const toRefundEvent = (refund: z.infer<typeof webhookRefundSchema>): RefundEvent | null => {
  const names = {
    providerPaymentId: refund.payment_intent,
    providerRefundId: refund.id,
    refundRef: refund.metadata?.kataar_refund_id ?? null,
  };
  switch (refund.status) {
    case STRIPE_REFUND_STATUS.SUCCEEDED:
      return { kind: PAYMENT_EVENT_KIND.REFUND_SUCCEEDED, ...names };
    case STRIPE_REFUND_STATUS.FAILED:
    case STRIPE_REFUND_STATUS.CANCELED:
      return { kind: PAYMENT_EVENT_KIND.REFUND_FAILED, ...names };
    default:
      return null;
  }
};
