import { timingSafeEqual } from 'node:crypto';
import type { z } from 'zod';
import type { PaymentProviderName } from '@kataar/shared';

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
  status: 'succeeded' | 'pending';
}

export type PaymentEvent =
  | { kind: 'payment_captured'; providerOrderRef: string; providerPaymentId: string; amountMinor: number; currency: string }
  | { kind: 'payment_failed'; providerOrderRef: string; providerPaymentId: string; reason: string }
  | {
      kind: 'refund_succeeded' | 'refund_failed';
      providerPaymentId: string;
      providerRefundId: string;
      /** The `refundRef` it was asked for under, or null for a refund made outside Kataar (the provider's dashboard). */
      refundRef: string | null;
    };

/** A payment the provider captured, as reconciliation sees it. */
export type CapturedPayment = Omit<Extract<PaymentEvent, { kind: 'payment_captured' }>, 'kind'>;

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

  constructor(provider: PaymentProviderName, status: number | undefined, retryable: boolean, message: string, options?: ErrorOptions & { reason?: string | null }) {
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

/** Calls a provider's API and returns its JSON body, or throws a PaymentProviderError saying whether to retry. */
export async function callProvider(provider: PaymentProviderName, url: string, init: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS) });
  } catch (error) {
    throw new PaymentProviderError(provider, undefined, true, `${provider} could not be reached`, { cause: error });
  }
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return body;

  // Rate limits, server errors and an earlier try still running (409) pass; anything else is the provider refusing.
  const retryable = response.status === 409 || response.status === 429 || response.status >= 500;
  const reason = errorText(body);
  throw new PaymentProviderError(provider, response.status, retryable, `${provider} answered ${response.status}: ${reason ?? 'no error description'}`, { reason });
}

/** A provider's response read through its schema; an unexpected shape is a refusal, not worth retrying. */
export function readResponse<T>(provider: PaymentProviderName, schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new PaymentProviderError(provider, undefined, false, `${provider} sent an unexpected response`);
  return parsed.data;
}

/** The provider's own error text (Razorpay: error.description, Stripe: error.message), shortened. */
function errorText(body: unknown): string | null {
  const error = (body as { error?: { description?: unknown; message?: unknown } } | null)?.error;
  const text = error?.description ?? error?.message;
  return typeof text === 'string' ? text.slice(0, 200) : null;
}

/** The single value of a header, or undefined when it is missing or repeated. */
export function singleHeader(headers: WebhookHeaders, name: string): string | undefined {
  const value = headers[name];
  return typeof value === 'string' ? value : undefined;
}

/** Compares two signatures in constant time, so an attacker cannot learn one byte by byte from response timing. */
export function signaturesMatch(expected: string, received: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** A webhook's JSON body, read only after its signature has been verified. */
export function webhookJson(rawBody: Buffer): unknown {
  try {
    return JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new InvalidWebhookError('Webhook body is not JSON');
  }
}
