import { createHmac } from 'node:crypto';
import { getUnixTime } from 'date-fns';
import { z } from 'zod';
import { HTTP_METHOD, PAYMENT_PROVIDER, REFUND_STATUS } from '@kataar/shared';
import { PAYMENT_EVENT_KIND } from '@/common/constants/payments.js';
import { RAZORPAY_EVENT, RAZORPAY_STATUS } from '@/modules/payments/constants/razorpay.js';
import {
  finalError,
  InvalidWebhookError,
  isSameSignature,
  LIST_PAGE_SIZE,
  parseWebhookJson,
  readSingleHeader,
} from '@/modules/payments/providers/payment-provider.js';
import { callRazorpay, notesSchema, readNote } from '@/modules/payments/providers/razorpay-api.js';
import type {
  CapturedPaymentPage,
  CreatePaymentRequest,
  PaymentCapturedEvent,
  PaymentEvent,
  PaymentFailedEvent,
  PaymentProvider,
  ProviderPayment,
  ProviderRefund,
  RazorpayConfig,
  RefundEvent,
  RefundRequest,
  WebhookHeaders,
} from '@/modules/payments/types/providers.js';

/** The note that holds our name for a refund. */
const REFUND_NOTE = 'kataar_refund_id';

const orderSchema = z.object({ id: z.string() });
const refundSchema = z.object({
  id: z.string(),
  payment_id: z.string(),
  status: z.string(),
  notes: notesSchema.optional(),
});
const refundListSchema = z.object({ items: z.array(refundSchema) });
const paymentListSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      order_id: z.string().nullish(),
      amount: z.number().int(),
      currency: z.string(),
      status: z.string(),
    }),
  ),
});
const webhookPaymentSchema = z.object({
  id: z.string(),
  order_id: z.string(),
  amount: z.number().int().optional(),
  currency: z.string().optional(),
  error_description: z.string().nullish(),
});
const webhookSchema = z.object({
  event: z.string(),
  payload: z.object({
    payment: z.object({ entity: webhookPaymentSchema }).optional(),
    refund: z.object({ entity: refundSchema }).optional(),
  }),
});

/** Razorpay: Orders API for payments (UPI, cards, netbanking), HMAC-signed webhooks. */
export class RazorpayProvider implements PaymentProvider {
  readonly name = 'razorpay';

  constructor(private readonly config: RazorpayConfig) {}

  async createPayment(request: CreatePaymentRequest): Promise<ProviderPayment> {
    // Razorpay has no idempotency key for orders: a retried create may leave an unused order behind, which
    // expires on its own and moves no money.
    const order = await callRazorpay(this.config, orderSchema, {
      method: HTTP_METHOD.POST,
      path: '/v1/orders',
      body: {
        amount: request.amountMinor,
        currency: request.currency,
        receipt: request.checkoutId,
        notes: { kataar_checkout_id: request.checkoutId },
      },
    });
    return {
      providerOrderRef: order.id,
      clientParams: { keyId: this.config.keyId, orderId: order.id },
    };
  }

  async refund(request: RefundRequest): Promise<ProviderRefund> {
    // No idempotency key for refunds either, so look for this refund before creating it: a retry finds the first.
    const refund = (await this.findRefund(request)) ?? (await this.createRefund(request));
    switch (refund.status) {
      case RAZORPAY_STATUS.PROCESSED:
        return { providerRefundId: refund.id, status: REFUND_STATUS.SUCCEEDED };
      case RAZORPAY_STATUS.FAILED:
        throw finalError(PAYMENT_PROVIDER.RAZORPAY, `Razorpay refund ${refund.id} failed`);
      default:
        return { providerRefundId: refund.id, status: REFUND_STATUS.PENDING };
    }
  }

  private async findRefund({ providerPaymentId, refundRef }: RefundRequest) {
    const { items } = await callRazorpay(this.config, refundListSchema, {
      method: HTTP_METHOD.GET,
      path: `${toPaymentPath(providerPaymentId)}/refunds?count=100`,
    });
    return items.find(({ notes }) => readNote(notes, REFUND_NOTE) === refundRef);
  }

  private createRefund({ providerPaymentId, amountMinor, refundRef }: RefundRequest) {
    return callRazorpay(this.config, refundSchema, {
      method: HTTP_METHOD.POST,
      path: `${toPaymentPath(providerPaymentId)}/refund`,
      body: {
        amount: amountMinor,
        speed: 'normal',
        receipt: refundRef,
        notes: { [REFUND_NOTE]: refundRef },
      },
    });
  }

  async listCapturedPayments(
    from: Date,
    to: Date,
    cursor: string | null,
  ): Promise<CapturedPaymentPage> {
    const skip = Number(cursor ?? 0);
    const query = new URLSearchParams({
      from: String(getUnixTime(from)),
      to: String(getUnixTime(to)),
      count: String(LIST_PAGE_SIZE),
      skip: String(skip),
    });
    const { items } = await callRazorpay(this.config, paymentListSchema, {
      method: HTTP_METHOD.GET,
      path: `/v1/payments?${query}`,
    });
    const payments = items.flatMap(({ id, order_id: orderId, amount, currency, status }) =>
      status === RAZORPAY_STATUS.CAPTURED && orderId
        ? [{ providerOrderRef: orderId, providerPaymentId: id, amountMinor: amount, currency }]
        : [],
    );
    const mayHaveMore = items.length === LIST_PAGE_SIZE;
    return { payments, nextCursor: mayHaveMore ? String(skip + LIST_PAGE_SIZE) : null };
  }

  parseWebhook(rawBody: Buffer, headers: WebhookHeaders, _now: Date): PaymentEvent | null {
    this.verifySignature(rawBody, readSingleHeader(headers, 'x-razorpay-signature'));

    const parsed = webhookSchema.safeParse(parseWebhookJson(rawBody));
    if (!parsed.success) {
      throw new InvalidWebhookError('Razorpay webhook is not an event');
    }
    const { event, payload } = parsed.data;
    switch (event) {
      case RAZORPAY_EVENT.PAYMENT_CAPTURED:
        return toCapturedEvent(payload.payment?.entity);
      case RAZORPAY_EVENT.PAYMENT_FAILED:
        return toFailedEvent(payload.payment?.entity);
      case RAZORPAY_EVENT.REFUND_PROCESSED:
        return toRefundEvent(PAYMENT_EVENT_KIND.REFUND_SUCCEEDED, payload.refund?.entity);
      case RAZORPAY_EVENT.REFUND_FAILED:
        return toRefundEvent(PAYMENT_EVENT_KIND.REFUND_FAILED, payload.refund?.entity);
      default:
        return null;
    }
  }

  private verifySignature(rawBody: Buffer, signature: string | undefined): void {
    const expected = createHmac('sha256', this.config.webhookSecret).update(rawBody).digest('hex');
    if (!signature || !isSameSignature(expected, signature)) {
      throw new InvalidWebhookError('Razorpay signature does not match');
    }
  }
}

const toPaymentPath = (providerPaymentId: string) =>
  `/v1/payments/${encodeURIComponent(providerPaymentId)}`;

const toCapturedEvent = (
  payment: z.infer<typeof webhookPaymentSchema> | undefined,
): PaymentCapturedEvent => {
  if (!payment?.amount || !payment.currency) {
    throw new InvalidWebhookError('Captured payment without an amount');
  }
  return {
    kind: PAYMENT_EVENT_KIND.PAYMENT_CAPTURED,
    providerOrderRef: payment.order_id,
    providerPaymentId: payment.id,
    amountMinor: payment.amount,
    currency: payment.currency,
  };
};

const toFailedEvent = (
  payment: z.infer<typeof webhookPaymentSchema> | undefined,
): PaymentFailedEvent => {
  if (!payment) {
    throw new InvalidWebhookError('Failed payment without a payment');
  }
  return {
    kind: PAYMENT_EVENT_KIND.PAYMENT_FAILED,
    providerOrderRef: payment.order_id,
    providerPaymentId: payment.id,
    reason: payment.error_description ?? 'Payment failed',
  };
};

const toRefundEvent = (
  kind: RefundEvent['kind'],
  refund: z.infer<typeof refundSchema> | undefined,
): RefundEvent => {
  if (!refund) {
    throw new InvalidWebhookError('Refund event without a refund');
  }
  return {
    kind,
    providerPaymentId: refund.payment_id,
    providerRefundId: refund.id,
    refundRef: readNote(refund.notes, REFUND_NOTE),
  };
};
