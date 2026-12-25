import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { InvalidWebhookError } from '@/modules/payments/providers/payment-provider.js';
import { StripeProvider } from '@/modules/payments/providers/stripe.js';

const WEBHOOK_SECRET = 'whsec_stripe_test';
const provider = new StripeProvider({
  apiUrl: 'http://stripe.invalid',
  secretKey: 'sk_test_x',
  webhookSecret: WEBHOOK_SECRET,
});
const NOW = new Date('2027-01-10T10:00:00Z');
const nowSeconds = Math.floor(NOW.getTime() / 1000);

/** Signs a body the way Stripe does: `t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.body">`. */
const delivery = (payload: object, signedAt = nowSeconds, secret = WEBHOOK_SECRET) => {
  const body = JSON.stringify(payload);
  const v1 = createHmac('sha256', secret).update(`${signedAt}.${body}`).digest('hex');
  return { body: Buffer.from(body), headers: { 'stripe-signature': `t=${signedAt},v1=${v1}` } };
};

const event = (type: string, object: object, id = 'evt_1') => ({
  id,
  object: 'event',
  type,
  data: { object },
});

describe('StripeProvider.parseWebhook', () => {
  it('turns a succeeded PaymentIntent into a payment_captured event', () => {
    const { body, headers } = delivery(
      event(
        'payment_intent.succeeded',
        { id: 'pi_1', amount_received: 4999, currency: 'usd', status: 'succeeded' },
        'evt_ok',
      ),
    );

    expect(provider.parseWebhook(body, headers, NOW)).toEqual({
      kind: 'payment_captured',
      providerOrderRef: 'pi_1',
      providerPaymentId: 'pi_1',
      amountMinor: 4999,
      currency: 'USD',
    });
  });

  it('turns a failed PaymentIntent into a payment_failed event with the reason', () => {
    const { body, headers } = delivery(
      event('payment_intent.payment_failed', {
        id: 'pi_1',
        last_payment_error: { message: 'Your card was declined.' },
      }),
    );

    expect(provider.parseWebhook(body, headers, NOW)).toMatchObject({
      kind: 'payment_failed',
      providerOrderRef: 'pi_1',
      reason: 'Your card was declined.',
    });
  });

  it.each([
    ['refund.created', 'succeeded', 'refund_succeeded'],
    ['refund.updated', 'succeeded', 'refund_succeeded'],
    ['refund.updated', 'failed', 'refund_failed'],
    ['refund.failed', 'failed', 'refund_failed'],
  ])('turns %s with status %s into %s, carrying our refund id back', (type, status, kind) => {
    const { body, headers } = delivery(
      event(type, {
        id: 're_1',
        payment_intent: 'pi_1',
        amount: 4999,
        status,
        metadata: { kataar_refund_id: 'refund-42' },
      }),
    );

    expect(provider.parseWebhook(body, headers, NOW)).toMatchObject({
      kind,
      providerPaymentId: 'pi_1',
      providerRefundId: 're_1',
      refundRef: 'refund-42',
    });
  });

  it.each([
    [
      'a pending refund',
      event('refund.created', {
        id: 're_1',
        payment_intent: 'pi_1',
        amount: 1,
        status: 'pending',
        metadata: {},
      }),
    ],
    ['an event type Kataar does not act on', event('customer.created', { id: 'cus_1' })],
  ])('ignores %s', (_case, payload) => {
    const { body, headers } = delivery(payload);
    expect(provider.parseWebhook(body, headers, NOW)).toBeNull();
  });

  it('accepts a delivery when any of several v1 signatures matches (Stripe sends several while a secret rolls)', () => {
    const { body, headers } = delivery(event('customer.created', { id: 'cus_1' }));
    const rolled = {
      'stripe-signature': headers['stripe-signature'].replace('v1=', 'v1=deadbeef,v1='),
    };

    expect(() => provider.parseWebhook(body, rolled, NOW)).not.toThrow();
  });

  it('refuses a correctly signed body that is not JSON', () => {
    const body = 'not json';
    const v1 = createHmac('sha256', WEBHOOK_SECRET).update(`${nowSeconds}.${body}`).digest('hex');

    expect(() =>
      provider.parseWebhook(
        Buffer.from(body),
        { 'stripe-signature': `t=${nowSeconds},v1=${v1}` },
        NOW,
      ),
    ).toThrow(InvalidWebhookError);
  });

  describe('refuses a delivery it cannot trust', () => {
    const payload = event('payment_intent.succeeded', {
      id: 'pi_1',
      amount_received: 4999,
      currency: 'usd',
    });
    const genuine = delivery(payload);

    it.each([
      [
        'a changed body',
        { ...genuine, body: Buffer.from(genuine.body.toString().replace('4999', '1')) },
      ],
      ['a signature made with another secret', delivery(payload, nowSeconds, 'whsec_other')],
      ['a signature older than five minutes (a replay)', delivery(payload, nowSeconds - 301)],
      [
        'a signature from more than five minutes in the future',
        delivery(payload, nowSeconds + 301),
      ],
      ['no signature', { ...genuine, headers: {} }],
      [
        'only a v0 signature',
        {
          ...genuine,
          headers: {
            'stripe-signature': genuine.headers['stripe-signature'].replace('v1=', 'v0='),
          },
        },
      ],
      [
        'a header without a timestamp',
        {
          ...genuine,
          headers: {
            'stripe-signature': genuine.headers['stripe-signature'].replace(/t=\d+,/, ''),
          },
        },
      ],
    ])('%s', (_case, tampered) => {
      expect(() => provider.parseWebhook(tampered.body, tampered.headers, NOW)).toThrow(
        InvalidWebhookError,
      );
    });
  });
});
