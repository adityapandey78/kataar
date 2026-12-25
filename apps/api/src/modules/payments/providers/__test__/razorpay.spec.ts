import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { InvalidWebhookError } from '@/modules/payments/providers/payment-provider.js';
import { RazorpayProvider } from '@/modules/payments/providers/razorpay.js';

const WEBHOOK_SECRET = 'whsec-razorpay-test';
const provider = new RazorpayProvider({
  apiUrl: 'http://razorpay.invalid',
  keyId: 'rzp_test_key',
  keySecret: 'rzp_test_secret',
  webhookSecret: WEBHOOK_SECRET,
});
const NOW = new Date('2027-01-10T10:00:00Z');

/** Signs a body the way Razorpay does: hex HMAC-SHA256 of the raw bytes with the webhook secret. */
const delivery = (payload: object, secret = WEBHOOK_SECRET) => {
  const body = JSON.stringify(payload);
  const signature = createHmac('sha256', secret).update(body).digest('hex');
  return {
    body: Buffer.from(body),
    headers: { 'x-razorpay-signature': signature, 'x-razorpay-event-id': 'evt_1' },
  };
};

const paymentEvent = (event: string, payment: object) => ({
  entity: 'event',
  event,
  contains: ['payment'],
  payload: { payment: { entity: payment } },
});
const refundEvent = (event: string, refund: object) => ({
  entity: 'event',
  event,
  contains: ['refund'],
  payload: { refund: { entity: refund } },
});

describe('RazorpayProvider.parseWebhook', () => {
  it('turns a captured payment into a payment_captured event', () => {
    const { body, headers } = delivery(
      paymentEvent('payment.captured', {
        id: 'pay_1',
        order_id: 'order_1',
        amount: 250_000,
        currency: 'INR',
        status: 'captured',
      }),
    );

    expect(provider.parseWebhook(body, headers, NOW)).toEqual({
      kind: 'payment_captured',
      providerOrderRef: 'order_1',
      providerPaymentId: 'pay_1',
      amountMinor: 250_000,
      currency: 'INR',
    });
  });

  it('turns a failed payment into a payment_failed event with the reason', () => {
    const { body, headers } = delivery(
      paymentEvent('payment.failed', {
        id: 'pay_2',
        order_id: 'order_1',
        error_description: 'Payment declined by bank',
      }),
    );

    expect(provider.parseWebhook(body, headers, NOW)).toMatchObject({
      kind: 'payment_failed',
      providerOrderRef: 'order_1',
      providerPaymentId: 'pay_2',
      reason: 'Payment declined by bank',
    });
  });

  it.each([
    ['refund.processed', 'processed', 'refund_succeeded'],
    ['refund.failed', 'failed', 'refund_failed'],
  ])('turns %s into %s, carrying our refund id back', (event, status, kind) => {
    const { body, headers } = delivery(
      refundEvent(event, {
        id: 'rfnd_1',
        payment_id: 'pay_1',
        amount: 250_000,
        status,
        notes: { kataar_refund_id: 'refund-42' },
      }),
    );

    expect(provider.parseWebhook(body, headers, NOW)).toMatchObject({
      kind,
      providerPaymentId: 'pay_1',
      providerRefundId: 'rfnd_1',
      refundRef: 'refund-42',
    });
  });

  it('reads a refund made outside Kataar (no notes, sent as an empty array) with no refund id of ours', () => {
    const { body, headers } = delivery(
      refundEvent('refund.processed', {
        id: 'rfnd_2',
        payment_id: 'pay_1',
        amount: 100,
        status: 'processed',
        notes: [],
      }),
    );

    expect(provider.parseWebhook(body, headers, NOW)).toMatchObject({
      kind: 'refund_succeeded',
      refundRef: null,
    });
  });

  it('ignores events Kataar does not act on', () => {
    const { body, headers } = delivery(
      paymentEvent('payment.authorized', { id: 'pay_1', order_id: 'order_1' }),
    );

    expect(provider.parseWebhook(body, headers, NOW)).toBeNull();
  });

  describe('refuses a delivery it cannot trust', () => {
    const genuine = delivery(
      paymentEvent('payment.captured', {
        id: 'pay_1',
        order_id: 'order_1',
        amount: 100,
        currency: 'INR',
      }),
    );

    it.each([
      [
        'a changed body',
        { ...genuine, body: Buffer.from(genuine.body.toString().replace('100', '1')) },
      ],
      [
        'a signature made with another secret',
        delivery(JSON.parse(genuine.body.toString()) as object, 'not-the-secret'),
      ],
      ['no signature', { ...genuine, headers: { 'x-razorpay-event-id': 'evt_1' } }],
      [
        'a signature of the wrong length',
        { ...genuine, headers: { ...genuine.headers, 'x-razorpay-signature': 'abc' } },
      ],
      [
        'two signature headers',
        { ...genuine, headers: { ...genuine.headers, 'x-razorpay-signature': ['a', 'b'] } },
      ],
    ])('%s', (_case, tampered) => {
      expect(() => provider.parseWebhook(tampered.body, tampered.headers, NOW)).toThrow(
        InvalidWebhookError,
      );
    });

    it('a signed body that is not an event', () => {
      const signedJunk = delivery({ hello: 'world' });
      expect(() => provider.parseWebhook(signedJunk.body, signedJunk.headers, NOW)).toThrow(
        InvalidWebhookError,
      );
    });
  });
});
