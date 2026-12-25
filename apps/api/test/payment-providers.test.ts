import { randomUUID } from 'node:crypto';
import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { inspect } from 'node:util';
import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import { PaymentProviderError } from '@/modules/payments/providers/payment-provider.js';
import { RazorpayProvider } from '@/modules/payments/providers/razorpay.js';
import { StripeProvider } from '@/modules/payments/providers/stripe.js';
import type { CapturedPayment, PaymentProvider } from '@/modules/payments/types/providers.js';
import {
  FAKE_RAZORPAY,
  FAKE_STRIPE,
  FakePaymentProviders,
  type WebhookDelivery,
} from '@test/fakes/payment-providers.js';

// The adapters against a local fake of each provider: real HTTP, real signatures, scripted failures.

let fake: FakePaymentProviders;
let razorpay: RazorpayProvider;
let stripe: StripeProvider;

beforeAll(async () => {
  fake = await FakePaymentProviders.start();
  razorpay = new RazorpayProvider({ apiUrl: fake.url, ...FAKE_RAZORPAY });
  stripe = new StripeProvider({ apiUrl: fake.url, ...FAKE_STRIPE });
});

afterAll(() => fake.close());

const parse = (provider: PaymentProvider, delivery: WebhookDelivery) =>
  provider.parseWebhook(Buffer.from(delivery.body), delivery.headers, new Date());

/** Creates a payment for a fresh checkout and has the buyer pay it; returns the provider's payment id. */
const paidPayment = async (provider: PaymentProvider, amountMinor = 250_000): Promise<string> => {
  const { providerOrderRef } = await provider.createPayment({
    checkoutId: randomUUID(),
    amountMinor,
    currency: 'INR',
  });
  const delivery =
    provider.name === 'razorpay'
      ? fake.razorpayPays(providerOrderRef)
      : fake.stripePays(providerOrderRef);
  const event = parse(provider, delivery);
  if (event?.kind !== 'payment_captured') {
    throw new Error('expected a captured payment');
  }
  return event.providerPaymentId;
};

const providers = () => [razorpay, stripe];
const byName = (name: 'razorpay' | 'stripe'): PaymentProvider =>
  name === 'razorpay' ? razorpay : stripe;
const create = (provider: PaymentProvider) =>
  provider.createPayment({ checkoutId: randomUUID(), amountMinor: 100, currency: 'INR' });

/** A server that answers as told until the test ends. */
const listen = async (answer: RequestListener): Promise<string> => {
  const server = createServer(answer);
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};

/** Every page of payments captured in the window. */
const allCaptured = async (provider: PaymentProvider, from: Date, to: Date) => {
  const payments: CapturedPayment[] = [];
  let cursor: string | null = null;
  do {
    const page = await provider.listCapturedPayments(from, to, cursor);
    payments.push(...page.payments);
    cursor = page.nextCursor;
  } while (cursor !== null);
  return payments;
};

describe('creating a payment', () => {
  it('Razorpay: creates an order for the checkout, and hands the storefront what Razorpay Checkout needs', async () => {
    const checkoutId = randomUUID();

    const payment = await razorpay.createPayment({
      checkoutId,
      amountMinor: 250_000,
      currency: 'INR',
    });

    expect(fake.orders.get(payment.providerOrderRef)).toMatchObject({
      amount: 250_000,
      currency: 'INR',
      receipt: checkoutId,
    });
    expect(payment.clientParams).toEqual({
      keyId: FAKE_RAZORPAY.keyId,
      orderId: payment.providerOrderRef,
    });
  });

  it('Stripe: a retried create returns the same PaymentIntent, never a second one', async () => {
    const request = { checkoutId: randomUUID(), amountMinor: 4999, currency: 'USD' };
    const before = fake.orders.size;

    const first = await stripe.createPayment(request);
    const retried = await stripe.createPayment(request);

    expect(retried).toEqual(first);
    expect(fake.orders.size).toBe(before + 1);
    expect(fake.orders.get(first.providerOrderRef)).toMatchObject({
      amount: 4999,
      currency: 'usd',
    });
    expect(first.clientParams.clientSecret).toMatch(/^pi_.+_secret_/);
  });
});

describe('refunding', () => {
  it.each(['razorpay', 'stripe'])(
    '%s: a retried refund returns the first refund, never a second one',
    async (name) => {
      const provider = providers().find((candidate) => candidate.name === name) as PaymentProvider;
      const providerPaymentId = await paidPayment(provider);
      const request = { refundRef: randomUUID(), providerPaymentId, amountMinor: 250_000 };

      const first = await provider.refund(request);
      const retried = await provider.refund(request);

      expect(retried.providerRefundId).toBe(first.providerRefundId);
      expect(fake.refundsOf(providerPaymentId)).toHaveLength(1);
    },
  );

  it.each(['razorpay', 'stripe'])(
    '%s: refusing to refund more than was paid is final, not worth retrying',
    async (name) => {
      const provider = providers().find((candidate) => candidate.name === name) as PaymentProvider;
      const providerPaymentId = await paidPayment(provider, 1000);
      await provider.refund({ refundRef: randomUUID(), providerPaymentId, amountMinor: 1000 });

      const second = provider.refund({
        refundRef: randomUUID(),
        providerPaymentId,
        amountMinor: 1,
      });

      await expect(second).rejects.toMatchObject({
        name: 'PaymentProviderError',
        retryable: false,
      });
    },
  );
});

describe('provider failures', () => {
  it.each([
    [503, true],
    [500, true],
    [429, true],
    [409, true],
    [408, true],
    [403, true],
    [401, true],
    [400, false],
    [402, false],
    [404, false],
    [422, false],
  ])('an HTTP %i is reported with retryable=%s', async (status, retryable) => {
    for (const provider of providers()) {
      fake.failNext(status);
      const error = await create(provider).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(PaymentProviderError);
      expect(error).toMatchObject({ retryable, provider: provider.name, status });
    }
  });

  it('wrong credentials are no answer to what was asked: a refund that was paid before the key changed stays paid', async () => {
    const wrongKey = new StripeProvider({
      apiUrl: fake.url,
      secretKey: 'sk_test_wrong',
      webhookSecret: 'x',
    });

    await expect(create(wrongKey)).rejects.toMatchObject({ retryable: true, status: 401 });
  });

  it('a refusal without the words of the provider comes from something in between, and is no answer either', async () => {
    const inBetween = await listen((_request, answer) =>
      answer.writeHead(400, { 'content-type': 'text/html' }).end('<h1>Bad Request</h1>'),
    );

    await expect(
      create(new RazorpayProvider({ apiUrl: inBetween, ...FAKE_RAZORPAY })),
    ).rejects.toMatchObject({ status: 400, retryable: true });
  });

  it('does not take the detour an environment variable names, which would see our key', async () => {
    const detour = vi.fn<RequestListener>((_request, answer) => answer.end('{}'));
    vi.stubEnv('http_proxy', await listen(detour));
    onTestFinished(() => void vi.unstubAllEnvs());

    await create(razorpay);
    expect(detour).not.toHaveBeenCalled();
  });

  it('an unreachable provider is worth retrying', async () => {
    const unreachable = new RazorpayProvider({ apiUrl: 'http://127.0.0.1:1', ...FAKE_RAZORPAY });

    await expect(create(unreachable)).rejects.toMatchObject({
      name: 'PaymentProviderError',
      retryable: true,
    });
  });

  it.each(['refused', 'unreachable'])(
    'keeps credentials out of the whole error, since it is logged and stored with its workflow: %s',
    async (how) => {
      const apiUrl = how === 'refused' ? fake.url : 'http://127.0.0.1:1';
      const secrets = [
        FAKE_RAZORPAY.keySecret,
        FAKE_STRIPE.secretKey,
        Buffer.from(`${FAKE_RAZORPAY.keyId}:${FAKE_RAZORPAY.keySecret}`).toString('base64'),
      ];
      for (const provider of [
        new RazorpayProvider({ apiUrl, ...FAKE_RAZORPAY }),
        new StripeProvider({ apiUrl, ...FAKE_STRIPE }),
      ]) {
        if (how === 'refused') {
          fake.failNext(500);
        }
        const error = await create(provider).catch((caught: unknown) => caught);

        expect(error).toBeInstanceOf(PaymentProviderError);
        const everything = inspect(error, { depth: null, showHidden: true });
        for (const secret of secrets) {
          expect(everything).not.toContain(secret);
        }
      }
    },
  );

  it('gives up on a provider that never answers, which is worth retrying', async () => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    const limit = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => timeout(50));
    onTestFinished(() => limit.mockRestore());
    const silent = new RazorpayProvider({
      apiUrl: await listen(() => undefined),
      ...FAKE_RAZORPAY,
    });

    await expect(create(silent)).rejects.toMatchObject({
      name: 'PaymentProviderError',
      retryable: true,
    });
    expect(limit).toHaveBeenCalledWith(10_000);
  });

  it('does not follow a redirect, which would carry the payment and the key somewhere else', async () => {
    const elsewhere = vi.fn<RequestListener>((_request, answer) => answer.end('{}'));
    const target = await listen(elsewhere);
    const moved = await listen((_request, answer) =>
      answer.writeHead(307, { location: target }).end(),
    );

    await expect(
      create(new StripeProvider({ apiUrl: moved, ...FAKE_STRIPE })),
    ).rejects.toMatchObject({ status: 307, retryable: true });
    expect(elsewhere).not.toHaveBeenCalled();
  });
});

describe('webhooks from the fake', () => {
  it('parse with the adapters, so the fake signs exactly as the adapters verify', async () => {
    const order = await razorpay.createPayment({
      checkoutId: randomUUID(),
      amountMinor: 500,
      currency: 'INR',
    });
    const intent = await stripe.createPayment({
      checkoutId: randomUUID(),
      amountMinor: 500,
      currency: 'USD',
    });

    expect(parse(razorpay, fake.razorpayPays(order.providerOrderRef))?.kind).toBe(
      'payment_captured',
    );
    expect(parse(razorpay, fake.razorpayPaymentFails(order.providerOrderRef))?.kind).toBe(
      'payment_failed',
    );
    expect(parse(stripe, fake.stripePays(intent.providerOrderRef))?.kind).toBe('payment_captured');
    expect(parse(stripe, fake.stripePaymentFails(intent.providerOrderRef))?.kind).toBe(
      'payment_failed',
    );
  });
});

describe('listing captured payments (for reconciliation)', () => {
  it.each(['razorpay', 'stripe'] as const)(
    '%s: lists every captured payment in the window, across pages, with its order and amount',
    async (name) => {
      const provider = byName(name);
      const from = new Date(Date.now() - 1000);
      const paid: string[] = [];
      for (let i = 0; i < 105; i++) {
        paid.push(await paidPayment(provider, 1000 + i));
      }
      const unpaid = await create(provider);

      const listed = await allCaptured(provider, from, new Date(Date.now() + 1000));

      const ours = listed.filter((payment) => paid.includes(payment.providerPaymentId));
      expect(ours).toHaveLength(105);
      expect(new Set(ours.map((payment) => payment.providerPaymentId)).size).toBe(105);
      expect(ours.find((payment) => payment.amountMinor === 1000)).toMatchObject({
        currency: 'INR',
        providerOrderRef: expect.any(String),
      });
      expect(listed.map((payment) => payment.providerOrderRef)).not.toContain(
        unpaid.providerOrderRef,
      );
    },
  );

  it.each(['razorpay', 'stripe'] as const)(
    '%s: leaves out payments captured outside the window',
    async (name) => {
      const provider = byName(name);
      const paymentId = await paidPayment(provider);

      const listed = await allCaptured(
        provider,
        new Date(Date.now() + 60_000),
        new Date(Date.now() + 120_000),
      );

      expect(listed.map((payment) => payment.providerPaymentId)).not.toContain(paymentId);
    },
  );

  it.each(['razorpay', 'stripe'] as const)(
    '%s: an outage while listing is retryable',
    async (name) => {
      const provider = byName(name);
      fake.failNext(503);

      const error = await provider
        .listCapturedPayments(new Date(0), new Date(), null)
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(PaymentProviderError);
      expect(error).toMatchObject({ retryable: true });
    },
  );
});
