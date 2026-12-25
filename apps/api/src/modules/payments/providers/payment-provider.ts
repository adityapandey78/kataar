import { timingSafeEqual } from 'node:crypto';
import axios, { type AxiosRequestConfig } from 'axios';
import type { z } from 'zod';
import type { PaymentProviderName } from '@kataar/shared';
import type { WebhookHeaders } from '@/modules/payments/types/providers.js';

/** Payments listed per request when reconciling. */
export const LIST_PAGE_SIZE = 100;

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

/** What was asked for may still work, or may even have happened: ask again later. */
export const retryableError = (
  provider: PaymentProviderName,
  message: string,
  options?: ErrorOptions,
) => new PaymentProviderError(provider, undefined, true, message, options);

/** The provider has said no, and will say it again. */
export const finalError = (provider: PaymentProviderName, message: string) =>
  new PaymentProviderError(provider, undefined, false, message);

/** A webhook whose signature does not verify, or whose signed body is not an event we understand. */
export class InvalidWebhookError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidWebhookError';
  }
}

const PROVIDER_TIMEOUT_MS = 10_000;
/** What a provider answers when it has looked at the request and says no. Everything else, like a changed key, a limit or a server in between, says nothing about it. */
const REFUSAL_STATUSES = [400, 402, 404, 422];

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
      const cause = new Error(error.message);
      throw retryableError(provider, `${provider} could not be reached`, { cause });
    });
  if (status >= 200 && status < 300) {
    return body;
  }

  const reason = readErrorText(body);
  // Without the provider's own words, something in between may have answered
  const isRefusal = REFUSAL_STATUSES.includes(status) && reason !== null;
  throw new PaymentProviderError(
    provider,
    status,
    !isRefusal,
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
    throw retryableError(provider, `${provider} sent an unexpected response`);
  }
  return parsed.data;
};

/** The provider's own error text (Razorpay: error.description, Stripe: error.message), shortened. */
const readErrorText = (body: unknown): string | null => {
  const error = (body as { error?: { description?: unknown; message?: unknown } } | null)?.error;
  const text = error?.description ?? error?.message;
  return typeof text === 'string' ? text.slice(0, 200) : null;
};

/** The single value of a header, or undefined when it is missing or repeated. */
export const readSingleHeader = (headers: WebhookHeaders, name: string): string | undefined => {
  const value = headers[name];
  return typeof value === 'string' ? value : undefined;
};

/** Compares two signatures in constant time, so an attacker cannot learn one byte by byte from response timing. */
export const isSameSignature = (expected: string, received: string): boolean => {
  const expectedBytes = Buffer.from(expected);
  const receivedBytes = Buffer.from(received);
  return (
    expectedBytes.length === receivedBytes.length && timingSafeEqual(expectedBytes, receivedBytes)
  );
};

/** A webhook's JSON body, read only after its signature has been verified. */
export const parseWebhookJson = (rawBody: Buffer): unknown => {
  try {
    return JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new InvalidWebhookError('Webhook body is not JSON');
  }
};
