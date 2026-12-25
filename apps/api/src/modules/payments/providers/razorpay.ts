import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { HTTP_METHOD, PAYMENT_PROVIDER, REFUND_STATUS } from '@kataar/shared';
import { PAYMENT_EVENT_KIND } from '@/common/constants/payments.js';
import { RAZORPAY_EVENT, RAZORPAY_STATUS } from '@/modules/payments/constants/razorpay.js';
import {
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
import {
  callRazorpay,
  type RazorpayCredentials,
  unixSeconds,
} from '@/modules/payments/providers/razorpay-api.js';

export interface RazorpayConfig extends RazorpayCredentials {
  webhookSecret: string;
}

// Razorpay sends `notes` as an empty array when there are none.
const notes = z.union([z.record(z.string(), z.unknown()), z.array(z.unknown())]).optional();
const ourRefundRef = (refundNotes: z.infer<typeof notes>) =>
  refundNotes && !Array.isArray(refundNotes) && typeof refundNotes.kataar_refund_id === 'string'
    ? refundNotes.kataar_refund_id
    : null;

const order = z.object({ id: z.string() });
const refund = z.object({ id: z.string(), payment_id: z.string(), status: z.string(), notes });
const refundList = z.object({ items: z.array(refund) });
const paymentList = z.object({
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
const webhook = z.object({
  event: z.string(),
  payload: z.object({
    payment: z
      .object({
        entity: z.object({
          id: z.string(),
          order_id: z.string(),
          amount: z.number().int().optional(),
          currency: z.string().optional(),
          error_description: z.string().nullish(),
        }),
      })
      .optional(),
    refund: z.object({ entity: refund }).optional(),
  }),
});

/** Razorpay: Orders API for payments (UPI, cards, netbanking), HMAC-signed webhooks. */
export class RazorpayProvider implements PaymentProvider {
  readonly name = 'razorpay';

  constructor(private readonly config: RazorpayConfig) {}

  async createPayment(request: CreatePaymentRequest): Promise<ProviderPayment> {
    // Razorpay has no idempotency key for orders: a retried create may leave an unused order behind, which
    // expires on its own and moves no money.
    const created = readResponse(
      PAYMENT_PROVIDER.RAZORPAY,
      order,
      await this.call(HTTP_METHOD.POST, '/v1/orders', {
        amount: request.amountMinor,
        currency: request.currency,
        receipt: request.checkoutId,
        notes: { kataar_checkout_id: request.checkoutId },
      }),
    );
    return {
      providerOrderRef: created.id,
      clientParams: { keyId: this.config.keyId, orderId: created.id },
    };
  }

  async refund(request: RefundRequest): Promise<ProviderRefund> {
    // No idempotency key for refunds either, so look for this refund before creating it: a retry finds the first.
    const paymentPath = `/v1/payments/${encodeURIComponent(request.providerPaymentId)}`;
    const existing = readResponse(
      PAYMENT_PROVIDER.RAZORPAY,
      refundList,
      await this.call(HTTP_METHOD.GET, `${paymentPath}/refunds?count=100`),
    ).items.find((item) => ourRefundRef(item.notes) === request.refundRef);
    const result =
      existing ??
      readResponse(
        PAYMENT_PROVIDER.RAZORPAY,
        refund,
        await this.call(HTTP_METHOD.POST, `${paymentPath}/refund`, {
          amount: request.amountMinor,
          speed: 'normal',
          receipt: request.refundRef,
          notes: { kataar_refund_id: request.refundRef },
        }),
      );

    switch (result.status) {
      case RAZORPAY_STATUS.PROCESSED:
        return { providerRefundId: result.id, status: REFUND_STATUS.SUCCEEDED };
      case RAZORPAY_STATUS.FAILED:
        throw new PaymentProviderError(
          PAYMENT_PROVIDER.RAZORPAY,
          undefined,
          false,
          `Razorpay refund ${result.id} failed`,
        );
      default:
        return { providerRefundId: result.id, status: REFUND_STATUS.PENDING };
    }
  }

  async listCapturedPayments(
    from: Date,
    to: Date,
    cursor: string | null,
  ): Promise<CapturedPaymentPage> {
    const skip = Number(cursor ?? 0);
    const query = new URLSearchParams({
      from: String(unixSeconds(from)),
      to: String(unixSeconds(to)),
      count: String(LIST_PAGE_SIZE),
      skip: String(skip),
    });
    const page = readResponse(
      PAYMENT_PROVIDER.RAZORPAY,
      paymentList,
      await this.call(HTTP_METHOD.GET, `/v1/payments?${query}`),
    ).items;
    return {
      payments: page.flatMap((payment) =>
        payment.status === RAZORPAY_STATUS.CAPTURED && payment.order_id
          ? [
              {
                providerOrderRef: payment.order_id,
                providerPaymentId: payment.id,
                amountMinor: payment.amount,
                currency: payment.currency,
              },
            ]
          : [],
      ),
      nextCursor: page.length === LIST_PAGE_SIZE ? String(skip + LIST_PAGE_SIZE) : null,
    };
  }

  parseWebhook(rawBody: Buffer, headers: WebhookHeaders, _now: Date): PaymentEvent | null {
    const signature = singleHeader(headers, 'x-razorpay-signature');
    const expected = createHmac('sha256', this.config.webhookSecret).update(rawBody).digest('hex');
    if (!signature || !signaturesMatch(expected, signature)) {
      throw new InvalidWebhookError('Razorpay signature does not match');
    }

    const parsed = webhook.safeParse(webhookJson(rawBody));
    if (!parsed.success) {
      throw new InvalidWebhookError('Razorpay webhook is not an event');
    }
    const { event, payload } = parsed.data;
    const payment = payload.payment?.entity;
    const refundEntity = payload.refund?.entity;

    switch (event) {
      case RAZORPAY_EVENT.PAYMENT_CAPTURED:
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
      case RAZORPAY_EVENT.PAYMENT_FAILED:
        if (!payment) {
          throw new InvalidWebhookError('Failed payment without a payment');
        }
        return {
          kind: PAYMENT_EVENT_KIND.PAYMENT_FAILED,
          providerOrderRef: payment.order_id,
          providerPaymentId: payment.id,
          reason: payment.error_description ?? 'Payment failed',
        };
      case RAZORPAY_EVENT.REFUND_PROCESSED:
      case RAZORPAY_EVENT.REFUND_FAILED:
        if (!refundEntity) {
          throw new InvalidWebhookError('Refund event without a refund');
        }
        return {
          kind:
            event === RAZORPAY_EVENT.REFUND_PROCESSED
              ? PAYMENT_EVENT_KIND.REFUND_SUCCEEDED
              : PAYMENT_EVENT_KIND.REFUND_FAILED,
          providerPaymentId: refundEntity.payment_id,
          providerRefundId: refundEntity.id,
          refundRef: ourRefundRef(refundEntity.notes),
        };
      default:
        return null;
    }
  }

  private call(
    method: typeof HTTP_METHOD.GET | typeof HTTP_METHOD.POST,
    path: string,
    body?: object,
  ): Promise<unknown> {
    return callRazorpay(this.config, method, path, body);
  }
}
