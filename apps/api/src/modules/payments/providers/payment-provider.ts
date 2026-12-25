import { timingSafeEqual } from 'node:crypto';
import axios, { type AxiosRequestConfig } from 'axios';
import type { z } from 'zod';
import { type PaymentProviderName, REFUND_STATUS } from '@kataar/shared';
import { PAYMENT_EVENT_KIND } from '@/common/constants/payments.js';

/** One interface over Razorpay and Stripe: create a payment, refund it, and read their webhooks. */

export interface CreatePaymentRequest {
  checkoutId: string;
  amountMinor: number;
  currency: string;
}

export interface ProviderPayment {
  /** Razorpay order id or Stripe PaymentIntent id: what the buyer pays against, and what webhooks refer to. */
  providerOrderRef: string;
  /** What the storefront hands the provider's checkout script. Never secret. */
  clientParams: Record<string, string>;
}

export interface RefundRequest {
  /** Names this refund at the provider: asking again under the same name never refunds twice. */
  refundRef: string;
  providerPaymentId: string;
  amountMinor: number;
}

export interface ProviderRefund {
  providerRefundId: string;
  status: typeof REFUND_STATUS.SUCCEEDED | typeof REFUND_STATUS.PENDING;
}

export type PaymentEvent =
  | {
      kind: typeof PAYMENT_EVENT_KIND.PAYMENT_CAPTURED;
      providerOrderRef: string;
      providerPaymentId: string;
      amountMinor: number;
      currency: string;
    }
  | {
      kind: typeof PAYMENT_EVENT_KIND.PAYMENT_FAILED;
      providerOrderRef: string;
      providerPaymentId: string;
      reason: string;
    }
  | {
      kind: typeof PAYMENT_EVENT_KIND.REFUND_SUCCEEDED | typeof PAYMENT_EVENT_KIND.REFUND_FAILED;
      providerPaymentId: string;
      providerRefundId: string;
      /** The `refundRef` it was asked for under, or null for a refund made outside Kataar (the provider's dashboard). */
      refundRef: string | null;
    };

/** A payment the provider captured, as reconciliation sees it. */
export type CapturedPayment = Omit<
  Extract<PaymentEvent, { kind: typeof PAYMENT_EVENT_KIND.PAYMENT_CAPTURED }>,
  'kind'
>;

export interface CapturedPaymentPage {
  payments: CapturedPayment[];
  /** Pass back for the next page; null on the last one. */
  nextCursor: string | null;
}

/** Payments listed per request when reconciling. */
export const LIST_PAGE_SIZE = 100;

export type WebhookHeaders = Record<string, string | string[] | undefined>;

export interface PaymentProvider {
  readonly name: PaymentProviderName;
  createPayment(request: CreatePaymentRequest): Promise<ProviderPayment>;
  refund(request: RefundRequest): Promise<ProviderRefund>;
  /** One page of the payments captured between `from` and `to` that belong to an order or PaymentIntent. */
  listCapturedPayments(from: Date, to: Date, cursor: string | null): Promise<CapturedPaymentPage>;
  /** Verifies the signature, then reads the event. Returns null for events Kataar does not act on. */
  parseWebhook(rawBody: Buffer, headers: WebhookHeaders, now: Date): PaymentEvent | null;
}

/** A provider call failed. `retryable` says whether trying again later can succeed (outage) or not (rejection). */
export class PaymentProviderError extends Error {
  readonly provider: PaymentProviderName;
  readonly status: number | undefined;
  readonly retryable: boolean;
  /** The provider's own words, when it gave any. */
  readonly reason: string | null;

  constructor(
    provider: PaymentProviderName,
    status: number | undefined,
    retryable: boolean,
    message: string,
    options?: ErrorOptions & { reason?: string | null },
  ) {
    super(message, options);
    this.name = 'PaymentProviderError';
    this.provider = provider;
    this.status = status;
    this.retryable = retryable;
    this.reason = options?.reason ?? null;
  }
}

/** A webhook whose signature does not verify, or whose signed body is not an event we understand. */
export class InvalidWebhookError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidWebhookError';
  }
}

const PROVIDER_TIMEOUT_MS = 10_000;
/** What a provider answers when it has looked at the request and says no. Everything else, like a changed key, a limit or a server in between, says nothing about it. */
const REFUSALS = [400, 402, 404, 422];

/** Calls a provider's API and returns its JSON body, or throws a PaymentProviderError saying whether to retry. */
export const callProvider = async (
  provider: PaymentProviderName,
  request: AxiosRequestConfig,
): Promise<unknown> => {
  // `signal` and not axios's `timeout`: that one starts again with every byte that arrives. No redirect and no proxy from the environment:
  // both would take our key somewhere else
  const { status, data: body } = await axios
    .request<unknown>({
      ...request,
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      maxRedirects: 0,
      proxy: false,
      validateStatus: null,
    })
    .catch((error: Error) => {
      // Only its words: axios's own error carries the request, and with it our key, into logs and stored workflows
      throw new PaymentProviderError(
        provider,
        undefined,
        true,
        `${provider} could not be reached`,
        { cause: new Error(error.message) },
      );
    });
  if (status >= 200 && status < 300) {
    return body;
  }

  const reason = errorText(body);
  const refused = REFUSALS.includes(status) && reason !== null;
  throw new PaymentProviderError(
    provider,
    status,
    !refused,
    `${provider} answered ${status}: ${reason ?? 'no error description'}`,
    { reason },
  );
};

/** A provider's response read through its schema. One that cannot be read is not a no: what was asked for may have happened. */
export const readResponse = <T>(
  provider: PaymentProviderName,
  schema: z.ZodType<T>,
  body: unknown,
): T => {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new PaymentProviderError(
      provider,
      undefined,
      true,
      `${provider} sent an unexpected response`,
    );
  }
  return parsed.data;
};

/** The provider's own error text (Razorpay: error.description, Stripe: error.message), shortened. */
const errorText = (body: unknown): string | null => {
  const error = (body as { error?: { description?: unknown; message?: unknown } } | null)?.error;
  const text = error?.description ?? error?.message;
  return typeof text === 'string' ? text.slice(0, 200) : null;
};

/** The single value of a header, or undefined when it is missing or repeated. */
export const singleHeader = (headers: WebhookHeaders, name: string): string | undefined => {
  const value = headers[name];
  return typeof value === 'string' ? value : undefined;
};

/** Compares two signatures in constant time, so an attacker cannot learn one byte by byte from response timing. */
export const signaturesMatch = (expected: string, received: string): boolean => {
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
};

/** A webhook's JSON body, read only after its signature has been verified. */
export const webhookJson = (rawBody: Buffer): unknown => {
  try {
    return JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new InvalidWebhookError('Webhook body is not JSON');
  }
};
