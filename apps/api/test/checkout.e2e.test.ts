import { randomUUID } from 'node:crypto';
import { DBOS } from '@dbos-inc/dbos-sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { RefundsService } from '@/modules/checkout/services/refunds.service.js';
import {
  type Checkout,
  CheckoutDriver,
  entriesFor,
  eventually,
  fakeProviderEnv,
  HOLD_TTL_SECONDS,
  ledgerFor,
  orderRefOf,
  reconcileFor,
} from '@test/checkout-driver.js';
import {
  FAKE_RAZORPAY,
  FakePaymentProviders,
  type WebhookDelivery,
} from '@test/fakes/payment-providers.js';
import {
  createOrganizer,
  createTestApp,
  inviteMember,
  type Organizer,
  ownerQuery,
  type TestApp,
} from '@test/support.js';

const FEE_BPS = 200;

describe('checkout (e2e)', () => {
  let fake: FakePaymentProviders;
  let testApp: TestApp;
  let organizer: Organizer;

  beforeAll(async () => {
    fake = await FakePaymentProviders.start();
    testApp = await createTestApp([], { PLATFORM_FEE_BPS: FEE_BPS, ...fakeProviderEnv(fake) });
    organizer = await createOrganizer(testApp, 'checkout');
    driver = new CheckoutDriver(testApp, organizer, fake);
  });

  afterAll(async () => {
    await testApp.app.close();
    await fake.close();
  });

  // --- helpers ---

  let driver: CheckoutDriver;
  const reconcile = () => reconcileFor(organizer, testApp);

  /** A sale whose refund the provider refused. */
  const refusedRefund = async (provider: 'stripe' | 'razorpay' = 'stripe') => {
    const sold = await driver.soldCheckout(provider);
    fake.failNext(400);
    await driver.refund(sold.checkout.id);
    const refused = await driver.settled(
      sold.checkout.id,
      (current) => current.refunds[0]?.status === 'failed',
    );
    return { ...sold, refundId: refused.refunds[0]?.id ?? '' };
  };
  const retry = (refundId: string, by = organizer) =>
    by.api('POST', `/v1/refunds/${refundId}/retry`);

  // --- opening a payment ---

  describe('opening a payment', () => {
    it('Razorpay: opens an order for all that the buyer pays and returns what Razorpay Checkout needs', async () => {
      const { hold, checkout, orderRef } = await driver.openCheckout('razorpay');

      expect(checkout).toMatchObject({
        holdId: hold.id,
        provider: 'razorpay',
        amountMinor: 517_700,
        currency: 'INR',
      });
      expect(checkout.clientParams).toEqual({ keyId: FAKE_RAZORPAY.keyId, orderId: orderRef });
      expect(fake.orders.get(orderRef)).toMatchObject({
        amount: 517_700,
        currency: 'INR',
        receipt: checkout.id,
      });
    });

    it('Stripe: opens a PaymentIntent and returns its client secret', async () => {
      const { checkout, orderRef } = await driver.openCheckout('stripe');

      expect(checkout.clientParams?.clientSecret).toMatch(/^pi_.+_secret_/);
      expect(fake.orders.get(orderRef)).toMatchObject({ currency: 'inr' });
    });

    it('keeps one checkout per hold: asking again returns it, asking with another provider is refused', async () => {
      const event = await driver.theatre();
      const hold = await driver.heldSeats(event);

      const first = await driver.startCheckout(hold.id, 'razorpay');
      const again = await driver.startCheckout(hold.id, 'razorpay');
      const otherProvider = await driver.startCheckout(hold.id, 'stripe');

      expect(first.statusCode).toBe(201);
      expect(again.statusCode).toBe(200);
      expect(again.json()).toMatchObject({ id: first.json<Checkout>().id, amountMinor: 517_700 });
      expect(otherProvider.statusCode).toBe(409);
      expect(otherProvider.json()).toMatchObject({ code: 'checkout.exists' });
    });

    it('gives every concurrent request for the same hold the one payment it recorded', async () => {
      const hold = await driver.heldSeats(await driver.theatre());

      const answers = await Promise.all(
        Array.from({ length: 4 }, () => driver.startCheckout(hold.id, 'razorpay')),
      );

      const orderIds = new Set(
        answers.map((answer) => answer.json<Checkout>().clientParams?.orderId),
      );
      expect(answers.map((answer) => answer.statusCode).toSorted()).toEqual([200, 200, 200, 201]);
      expect(orderIds.size).toBe(1);
      expect(orderIds).toContain(
        (await driver.getCheckout(answers[0]?.json<Checkout>().id ?? '')).clientParams?.orderId,
      );
    });

    it('refuses a hold that is no longer active', async () => {
      const event = await driver.theatre();
      const released = await driver.heldSeats(event, 1);
      await organizer.api('DELETE', `/v1/holds/${released.id}`);

      const res = await driver.startCheckout(released.id, 'razorpay');

      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ code: 'hold.not_active' });
    });

    it.each([
      ['an unknown provider', { provider: 'paypal' }],
      ['no provider', {}],
      ['extra fields', { provider: 'razorpay', amountMinor: 1 }],
    ])('rejects a request with %s', async (_case, body) => {
      const hold = await driver.heldSeats(await driver.theatre(), 1);
      expect((await organizer.api('POST', `/v1/holds/${hold.id}/checkout`, body)).statusCode).toBe(
        400,
      );
    });
  });

  // --- paying ---

  describe('paying', () => {
    it.each(['razorpay', 'stripe'] as const)(
      '%s: a captured payment becomes a booking, and the sale is in the ledger',
      async (provider) => {
        const { event, hold, checkout, orderRef } = await driver.openCheckout(provider);

        expect((await driver.deliver(driver.buyerPays(checkout, orderRef))).statusCode).toBe(200);
        const done = await driver.settled(checkout.id, (current) => current.status === 'completed');

        expect(done.status).toBe('completed');
        expect(done.bookingId).toEqual(expect.any(String));
        expect(await driver.availableIn(event.event.id)).toBe(8);
        const fee = Math.round((hold.totalMinor * FEE_BPS) / 10_000);
        const gst = Math.round(fee * 0.18);
        expect(await ledgerFor(checkout.id)).toEqual({
          // Two tickets of ₹2,500, and ₹88.50 on each of them: 3% and the GST on it
          gateway_clearing: hold.totalMinor + 2 * 8_850,
          organizer_payable: -(hold.totalMinor - fee - gst),
          platform_fee_revenue: -fee,
          gst_payable: -gst,
          booking_fee_revenue: -2 * 7_500,
          booking_fee_gst_payable: -2 * 1_350,
        });
      },
    );

    it('a webhook delivered several times at once books once and posts once', async () => {
      const { checkout, orderRef } = await driver.openCheckout();
      const delivery = driver.buyerPays(checkout, orderRef);

      const answers = await Promise.all([
        driver.deliver(delivery),
        driver.deliver(delivery),
        driver.deliver(delivery),
      ]);
      await driver.settled(checkout.id, (current) => current.status === 'completed');
      await driver.deliver(delivery);

      expect(answers.map((answer) => answer.statusCode)).toEqual([200, 200, 200]);
      expect(await entriesFor(checkout.id)).toEqual(['sale', 'booking_fee']);
      expect(
        (await ownerQuery('select id from bookings where hold_id = $1', [checkout.holdId])).length,
      ).toBe(1);
    });

    it('a failed attempt keeps the checkout open, and a later success completes it', async () => {
      const { checkout, orderRef } = await driver.openCheckout();

      await driver.deliver(fake.razorpayPaymentFails(orderRef));
      const afterFailure = await driver.settled(
        checkout.id,
        (current) => current.failureReason !== null,
      );
      await driver.deliver(fake.razorpayPays(orderRef));
      const done = await driver.settled(checkout.id, (current) => current.status === 'completed');

      expect(afterFailure).toMatchObject({
        status: 'awaiting_payment',
        failureReason: 'Payment declined by bank',
      });
      expect(done.status).toBe('completed');
    });

    it('a failure delivered after the success (out of order) changes nothing', async () => {
      const { checkout, orderRef } = await driver.openCheckout();
      const lateFailure = fake.razorpayPaymentFails(orderRef);

      await driver.deliver(fake.razorpayPays(orderRef));
      await driver.settled(checkout.id, (current) => current.status === 'completed');
      expect((await driver.deliver(lateFailure)).statusCode).toBe(200);

      expect(await driver.getCheckout(checkout.id)).toMatchObject({ status: 'completed' });
      expect(await entriesFor(checkout.id)).toEqual(['sale', 'booking_fee']);
    });
  });

  // --- late payments ---

  describe('payments that arrive too late', () => {
    it.each(['razorpay', 'stripe'] as const)(
      '%s: a payment after the hold expired is refunded in full, never booked, and the ledger nets to zero',
      async (provider) => {
        const { event, checkout, orderRef } = await driver.openCheckout(provider);
        testApp.clock.advance(HOLD_TTL_SECONDS + 1);

        await driver.deliver(driver.buyerPays(checkout, orderRef));
        if (provider === 'razorpay') {
          // Razorpay refunds settle later, by webhook.
          const [paymentId = ''] = driver.paymentIdsOf(orderRef);
          const providerRefund = await eventually(() => fake.refundsOf(paymentId)[0]);
          await driver.deliver(fake.razorpayRefundSettles(providerRefund?.id ?? ''));
        }
        const refunded = await driver.settled(
          checkout.id,
          (current) => current.status === 'refunded',
        );

        expect(refunded).toMatchObject({
          status: 'refunded',
          bookingId: null,
          refunds: [{ reason: 'late_payment', status: 'succeeded' }],
        });
        expect(await driver.availableIn(event.event.id)).toBe(10);
        const refundId = refunded.refunds[0]?.id ?? '';
        expect(await entriesFor(refundId)).toEqual(['payment_to_refund', 'refund']);
        expect(
          Object.values(await ledgerFor(checkout.id, refundId)).every((balance) => balance === 0),
        ).toBe(true);
      },
    );

    it('a second payment for a completed checkout is refunded, and the booking stands', async () => {
      const { checkout, orderRef } = await driver.openCheckout('razorpay');
      await driver.deliver(fake.razorpayPays(orderRef));
      await driver.settled(checkout.id, (current) => current.status === 'completed');

      await driver.deliver(fake.razorpayPays(orderRef));
      const afterSecond = await driver.settled(
        checkout.id,
        (current) => current.refunds.length > 0,
      );

      expect(afterSecond).toMatchObject({
        status: 'completed',
        refunds: [{ reason: 'duplicate_payment', amountMinor: checkout.amountMinor }],
      });
      expect(await entriesFor(checkout.id)).toEqual(['sale', 'booking_fee']);
    });
  });

  // --- organizer refunds ---

  describe('organizer refunds', () => {
    it('Stripe: refunds a sold booking in full, puts its seats back on sale, and every account nets to zero', async () => {
      const { event, checkout, paymentId } = await driver.soldCheckout('stripe');

      const res = await driver.refund(checkout.id);
      const refunded = await driver.settled(
        checkout.id,
        (current) => current.status === 'refunded',
      );

      expect(res.statusCode).toBe(202);
      expect(res.json<Checkout>().status).toBe('refunding');
      expect(refunded.refunds).toMatchObject([
        { reason: 'organizer_request', status: 'succeeded', amountMinor: checkout.amountMinor },
      ]);
      expect(fake.refundsOf(paymentId)).toMatchObject([{ amount: checkout.amountMinor }]);
      expect(await driver.availableIn(event.event.id)).toBe(10);
      const refundId = refunded.refunds[0]?.id ?? '';
      expect(await entriesFor(refundId)).toEqual([
        'sale_reversal',
        'booking_fee_reversal',
        'refund',
      ]);
      expect(
        Object.values(await ledgerFor(checkout.id, refundId)).every((balance) => balance === 0),
      ).toBe(true);
    });

    it('charges no booking fee for a hold that has none, and a refund gives back what was paid', async () => {
      const event = await driver.theatre();
      const hold = await driver.heldSeats(event);
      // As placed before there was a booking fee
      await ownerQuery('update holds set booking_fee_minor = 0 where id = $1', [hold.id]);
      const checkout = (await driver.startCheckout(hold.id, 'stripe')).json<Checkout>();
      expect(checkout.amountMinor).toBe(hold.totalMinor);

      await driver.deliver(driver.buyerPays(checkout));
      await driver.settled(checkout.id, (current) => current.status === 'completed');
      expect(await entriesFor(checkout.id)).toEqual(['sale']);

      await driver.refund(checkout.id);
      const refunded = await driver.settled(
        checkout.id,
        (current) => current.status === 'refunded',
      );
      expect(refunded.refunds).toMatchObject([
        { status: 'succeeded', amountMinor: hold.totalMinor },
      ]);
      const refundId = refunded.refunds[0]?.id ?? '';
      expect(await entriesFor(refundId)).toEqual(['sale_reversal', 'refund']);
      expect(
        Object.values(await ledgerFor(checkout.id, refundId)).every((balance) => balance === 0),
      ).toBe(true);
    });

    it('puts general admission places back on sale too', async () => {
      const event = await driver.theatre();
      const floor = event.venue.sections[1]?.id ?? '';
      const placesLeft = async () =>
        (await organizer.api('GET', `/v1/events/${event.event.id}/availability`))
          .json<{ sections: { sectionId: string; available: number }[] }>()
          .sections.find((section) => section.sectionId === floor)?.available;
      const before = await placesLeft();
      const hold = (
        await organizer.api('POST', `/v1/events/${event.event.id}/holds`, {
          generalAdmission: [{ sectionId: floor, quantity: 3 }],
        })
      ).json<{ id: string }>();
      const opened = (await driver.startCheckout(hold.id, 'stripe')).json<Checkout>();
      await driver.deliver(driver.buyerPays(opened, orderRefOf(opened)));
      await driver.settled(opened.id, (current) => current.status === 'completed');
      const whileSold = await placesLeft();

      await driver.refund(opened.id);
      await driver.settled(opened.id, (current) => current.status === 'refunded');

      expect(whileSold).toBe((before ?? 0) - 3);
      expect(await placesLeft()).toBe(before);
    });

    it('Razorpay: the refund settles when Razorpay reports it processed', async () => {
      const { checkout, paymentId } = await driver.soldCheckout('razorpay');

      await driver.refund(checkout.id);
      const providerRefund = await eventually(() => fake.refundsOf(paymentId)[0]);
      const pending = await driver.getCheckout(checkout.id);
      await driver.deliver(fake.razorpayRefundSettles(providerRefund?.id ?? ''));
      const refunded = await driver.settled(
        checkout.id,
        (current) => current.status === 'refunded',
      );

      expect(pending).toMatchObject({ status: 'refunding', refunds: [{ status: 'pending' }] });
      expect(refunded.refunds).toMatchObject([{ status: 'succeeded' }]);
    });

    it('asked several times at once, refunds once and releases the seats once', async () => {
      const { event, checkout, paymentId } = await driver.soldCheckout('stripe');

      const answers = await Promise.all([
        driver.refund(checkout.id),
        driver.refund(checkout.id),
        driver.refund(checkout.id),
      ]);
      await driver.settled(checkout.id, (current) => current.status === 'refunded');
      const again = await driver.refund(checkout.id);

      expect(answers.map((answer) => answer.statusCode)).toEqual([202, 202, 202]);
      expect(again.statusCode).toBe(202);
      expect(fake.refundsOf(paymentId)).toHaveLength(1);
      expect(await driver.availableIn(event.event.id)).toBe(10);
      const refunds = (await driver.getCheckout(checkout.id)).refunds;
      expect(refunds).toHaveLength(1);
      expect(await entriesFor(refunds[0]?.id ?? '')).toEqual([
        'sale_reversal',
        'booking_fee_reversal',
        'refund',
      ]);
    });

    it('keeps retrying through a provider outage', async () => {
      const { checkout } = await driver.soldCheckout('stripe');
      fake.failNext(503, 2);

      await driver.refund(checkout.id);
      const refunded = await driver.settled(
        checkout.id,
        (current) => current.status === 'refunded',
      );

      expect(refunded.refunds).toMatchObject([{ status: 'succeeded' }]);
    });

    it.each([
      ['stripe', 3],
      ['razorpay', 4], // which is asked for the refunds there are before each new one
    ] as const)(
      '%s: asks until it gets an answer that can be read, and the money moves once',
      async (provider, questions) => {
        const { checkout, paymentId } = await driver.soldCheckout(provider);
        const before = fake.calls.length;
        fake.loseRefundAnswers = 1;

        await driver.refund(checkout.id);
        const [sent] = await eventually(
          () => fake.refundsOf(paymentId),
          (found) => found.length > 0,
        );
        // The key is changed in between, which says nothing about the refund
        fake.failNext(401);
        if (provider === 'razorpay') {
          await driver.deliver(fake.razorpayRefundSettles(sent!.id));
        }
        await eventually(
          () => fake.calls.slice(before).filter(({ path }) => path.includes('refund')),
          (asked) => asked.length === questions,
        );
        const { refunds } = await driver.settled(
          checkout.id,
          (current) => current.status === 'refunded',
        );

        expect(refunds).toMatchObject([{ status: 'succeeded' }]);
        expect(fake.refundsOf(paymentId)).toHaveLength(1);
        expect(await entriesFor(refunds[0]?.id ?? '')).toEqual([
          'sale_reversal',
          'booking_fee_reversal',
          'refund',
        ]);
      },
    );

    it('marks the refund failed when the provider refuses it, and the money stays owed to the buyer', async () => {
      const { checkout } = await driver.soldCheckout('stripe');
      fake.failNext(400);

      await driver.refund(checkout.id);
      const refused = await driver.settled(
        checkout.id,
        (current) => current.refunds[0]?.status === 'failed',
      );

      expect(refused).toMatchObject({ status: 'refunding', refunds: [{ status: 'failed' }] });
      expect((await ledgerFor(checkout.id, refused.refunds[0]?.id ?? '')).refunds_payable).toBe(
        -checkout.amountMinor,
      );
    });

    describe('trying a refused refund again', () => {
      it.each(['stripe', 'razorpay'] as const)(
        '%s: sends the money once, however often it is asked',
        async (provider) => {
          const { checkout, paymentId, refundId } = await refusedRefund(provider);

          const answers = await Promise.all([retry(refundId), retry(refundId), retry(refundId)]);
          expect(answers.map((res) => res.statusCode)).toEqual([202, 202, 202]);
          const [sent] = await eventually(
            () => fake.refundsOf(paymentId),
            (found) => found.length > 0,
          );
          if (provider === 'razorpay') {
            await driver.deliver(fake.razorpayRefundSettles(sent!.id));
          }
          const done = await driver.settled(
            checkout.id,
            (current) => current.status === 'refunded',
          );

          expect(done).toMatchObject({
            status: 'refunded',
            refunds: [{ id: refundId, status: 'succeeded' }],
          });
          expect(fake.refundsOf(paymentId)).toHaveLength(1);
          expect(await entriesFor(refundId)).toEqual([
            'sale_reversal',
            'booking_fee_reversal',
            'refund',
          ]);
          expect((await ledgerFor(checkout.id, refundId)).refunds_payable ?? 0).toBe(0);
          expect((await retry(refundId)).statusCode).toBe(202);
          expect(fake.refundsOf(paymentId)).toHaveLength(1);
        },
      );

      it('is not stopped by the first refusal arriving again', async () => {
        const { checkout, paymentId } = await driver.soldCheckout('razorpay');
        await driver.refund(checkout.id);
        const [first] = await eventually(
          () => fake.refundsOf(paymentId),
          (found) => found.length > 0,
        );
        const refusal = fake.razorpayRefundSettles(first!.id, 'failed');
        await driver.deliver(refusal);
        const refundId = (
          await driver.settled(checkout.id, (current) => current.refunds[0]?.status === 'failed')
        ).refunds[0]!.id;

        await retry(refundId);
        await driver.deliver(refusal);
        const sent = await eventually(
          () => fake.refundsOf(paymentId),
          (found) => found.length === 2,
        );
        expect((await driver.getCheckout(checkout.id)).refunds).toMatchObject([
          { status: 'pending' },
        ]);
        await driver.deliver(fake.razorpayRefundSettles(sent[1]!.id));

        expect(
          (await driver.settled(checkout.id, (current) => current.status === 'refunded')).status,
        ).toBe('refunded');
      });

      it('is offered even if the database failed while the refusal was written down', async () => {
        const settle = vi
          .spyOn(testApp.app.get(RefundsService), 'applyOutcome')
          .mockRejectedValueOnce(new Error('connection lost'));
        const { refundId } = await refusedRefund();
        expect(settle).toHaveBeenCalledTimes(2);
        settle.mockRestore();
        expect(refundId).not.toBe('');
      });

      it('stays owed when it is refused once more, and can be tried again', async () => {
        const { checkout, refundId } = await refusedRefund();
        fake.failNext(400);
        await retry(refundId);
        await eventually(
          async () =>
            (
              await ownerQuery<{ attempt: number; status: string }>(
                'select attempt, status from refunds where id = $1',
                [refundId],
              )
            )[0],
          (row) => row?.attempt === 2 && row.status === 'failed',
        );
        expect((await ledgerFor(checkout.id, refundId)).refunds_payable).toBe(
          -checkout.amountMinor,
        );

        await retry(refundId);
        expect(
          (await driver.settled(checkout.id, (current) => current.status === 'refunded')).status,
        ).toBe('refunded');
      });

      it('is offered when the bank sends back a refund that was paid, and every account ends at zero', async () => {
        const { checkout, paymentId } = await driver.soldCheckout('stripe');
        await driver.refund(checkout.id);
        const refundId = (
          await driver.settled(checkout.id, (current) => current.status === 'refunded')
        ).refunds[0]!.id;
        const comesBack = fake.stripeRefundComesBack(
          fake.refundsOf(paymentId)[0]!.id,
          testApp.clock.now(),
        );
        await driver.deliver(comesBack);
        await driver.deliver(comesBack);

        expect(await driver.getCheckout(checkout.id)).toMatchObject({
          status: 'refunding',
          refunds: [{ status: 'failed' }],
        });
        expect((await ledgerFor(checkout.id, refundId)).refunds_payable).toBe(
          -checkout.amountMinor,
        );

        await retry(refundId);
        await driver.settled(checkout.id, (current) => current.status === 'refunded');
        expect((await entriesFor(refundId)).toSorted()).toEqual([
          'booking_fee_reversal',
          'refund',
          'refund',
          'refund_returned',
          'sale_reversal',
        ]);
        expect(
          Object.values(await ledgerFor(checkout.id, refundId)).every((balance) => balance === 0),
        ).toBe(true);
      });

      it('stays owed when old news arrives after the money came back twice', async () => {
        const { checkout, paymentId } = await driver.soldCheckout('stripe');
        await driver.refund(checkout.id);
        const refundId = (
          await driver.settled(checkout.id, (current) => current.status === 'refunded')
        ).refunds[0]!.id;
        await driver.deliver(
          fake.stripeRefundComesBack(fake.refundsOf(paymentId)[0]!.id, testApp.clock.now()),
        );
        await retry(refundId);
        await driver.settled(checkout.id, (current) => current.status === 'refunded');
        await driver.deliver(
          fake.stripeRefundComesBack(fake.refundsOf(paymentId)[1]!.id, testApp.clock.now()),
        );

        await testApp.app
          .get(RefundsService)
          .applyOutcome(
            organizer.orgId,
            { refundId, attempt: 1 },
            'succeeded',
            fake.refundsOf(paymentId)[0]!.id,
          );
        expect(await driver.getCheckout(checkout.id)).toMatchObject({
          status: 'refunding',
          refunds: [{ status: 'failed' }],
        });
        expect((await ledgerFor(checkout.id, refundId)).refunds_payable).toBe(
          -checkout.amountMinor,
        );
      });

      it('is written down with who asked, and is not for another organization', async () => {
        const { refundId } = await refusedRefund();
        expect((await retry(refundId, await createOrganizer(testApp, 'stranger'))).statusCode).toBe(
          404,
        );
        expect(
          (
            await (
              await inviteMember(testApp, organizer)
            ).request('POST', `/v1/refunds/${refundId}/retry`)
          ).statusCode,
        ).toBe(403);
        await retry(refundId);

        const audit = (await organizer.owner.request('GET', '/v1/audit-events?limit=100')).json<{
          data: { action: string; target: { id: string } | null }[];
        }>();
        expect(
          audit.data.filter((entry) => entry.target?.id === refundId).map((entry) => entry.action),
        ).toEqual(['refund.retried']);
      });
    });

    it('records who refunded the booking in the audit trail', async () => {
      const { checkout } = await driver.soldCheckout('stripe');

      await driver.refund(checkout.id);

      const audit = (await organizer.owner.request('GET', '/v1/audit-events?limit=100')).json<{
        data: { action: string; target: { id: string } | null }[];
      }>();
      expect(
        audit.data
          .filter((entry) => entry.target?.id === checkout.bookingId)
          .map((entry) => entry.action),
      ).toContain('booking.refunded');
    });

    it('refuses to refund a checkout that was never paid', async () => {
      const { checkout } = await driver.openCheckout('stripe');

      const res = await driver.refund(checkout.id);

      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ code: 'checkout.not_refundable' });
    });

    it("lets only managers refund, and only their own organization's checkouts", async () => {
      const { checkout } = await driver.soldCheckout('stripe');
      const member = await inviteMember(testApp, organizer);
      const other = await createOrganizer(testApp, 'refund-other');

      expect((await member.request('POST', `/v1/checkouts/${checkout.id}/refund`)).statusCode).toBe(
        403,
      );
      expect((await other.api('POST', `/v1/checkouts/${checkout.id}/refund`)).statusCode).toBe(404);
      expect((await driver.getCheckout(checkout.id)).status).toBe('completed');
    });
  });

  // --- daily reconciliation ---

  describe('daily reconciliation', () => {
    it('settles a payment whose webhook never arrived', async () => {
      const { checkout, orderRef } = await driver.openCheckout('razorpay');
      fake.razorpayPays(orderRef); // the webhook is lost

      await reconcile();

      expect(await driver.getCheckout(checkout.id)).toMatchObject({
        status: 'completed',
        bookingId: expect.any(String),
      });
      expect(await entriesFor(checkout.id)).toEqual(['sale', 'booking_fee']);
    });

    it('refunds a late payment whose webhook never arrived', async () => {
      const { checkout, orderRef } = await driver.openCheckout('stripe');
      testApp.clock.advance(HOLD_TTL_SECONDS + 1);
      fake.stripePays(orderRef, testApp.clock.now()); // the webhook is lost

      await reconcile();
      const refunded = await driver.settled(
        checkout.id,
        (current) => current.status === 'refunded',
      );

      expect(refunded).toMatchObject({
        bookingId: null,
        refunds: [{ reason: 'late_payment', status: 'succeeded' }],
      });
    });

    it('changes nothing for payments already settled', async () => {
      const { checkout, paymentId } = await driver.soldCheckout('stripe');

      await reconcile();
      await reconcile();

      expect(await driver.getCheckout(checkout.id)).toMatchObject({
        status: 'completed',
        refunds: [],
      });
      expect(await entriesFor(checkout.id)).toEqual(['sale', 'booking_fee']);
      expect(fake.refundsOf(paymentId)).toEqual([]);
    });

    it('starts a refund that a crash left recorded but never started', async () => {
      const { checkout, paymentId } = await driver.soldCheckout('stripe');
      // What a crash between the refund request's commit and its workflow start leaves behind.
      await testApp.app.get(TenantDb).withTenant(organizer.orgId, (tx) =>
        testApp.app.get(RefundsService).recordRefund(tx, {
          orgId: organizer.orgId,
          checkoutId: checkout.id,
          provider: 'stripe',
          providerPaymentId: paymentId,
          amountMinor: checkout.amountMinor,
          currency: checkout.currency,
          reason: 'organizer_request',
        }),
      );
      await ownerQuery(
        "update refunds set created_at = now() - interval '16 minutes' where checkout_id = $1",
        [checkout.id],
      );

      await reconcile();
      const refunded = await driver.settled(
        checkout.id,
        (current) => current.status === 'refunded',
      );

      expect(refunded.refunds).toMatchObject([
        { reason: 'organizer_request', status: 'succeeded' },
      ]);
    });

    it('starts a second try that a crash left unstarted', async () => {
      const { checkout, refundId } = await refusedRefund();
      await ownerQuery(
        "update refunds set status = 'pending', attempt = 2, created_at = now() - interval '16 minutes' where id = $1",
        [refundId],
      );

      await reconcile();

      expect(
        (await driver.settled(checkout.id, (current) => current.status === 'refunded')).status,
      ).toBe('refunded');
    });

    it('runs every day', async () => {
      const schedules = await DBOS.listSchedules();

      expect(
        schedules.find((schedule) => schedule.scheduleName === 'daily-reconciliation'),
      ).toMatchObject({ schedule: '30 3 * * *' });
    });
  });

  // --- the hold while a payment is open ---

  describe('the hold while a payment is open', () => {
    it.each([
      [
        'confirmed directly',
        (holdId: string) => organizer.api('POST', `/v1/holds/${holdId}/confirm`),
      ],
      ['released', (holdId: string) => organizer.api('DELETE', `/v1/holds/${holdId}`)],
    ])('cannot be %s', async (_case, act) => {
      const { hold } = await driver.openCheckout();

      const res = await act(hold.id);

      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ code: 'hold.checkout_in_progress' });
    });
  });

  // --- webhooks ---

  describe('webhook endpoint', () => {
    it.each([
      [
        'a tampered body',
        (delivery: WebhookDelivery) => ({
          ...delivery,
          body: delivery.body.replace('captured', 'Captured'),
        }),
      ],
      [
        'no signature',
        (delivery: WebhookDelivery) => ({
          ...delivery,
          headers: { 'content-type': 'application/json' },
        }),
      ],
    ])('refuses %s with 400 and changes nothing', async (_case, tamper) => {
      const { checkout, orderRef } = await driver.openCheckout();

      const res = await driver.deliver(tamper(fake.razorpayPays(orderRef)));

      expect(res.statusCode).toBe(400);
      expect(res.json()).toMatchObject({ code: 'webhook.invalid' });
      expect(await driver.getCheckout(checkout.id)).toMatchObject({ status: 'awaiting_payment' });
    });

    it('acknowledges a payment for an order Kataar does not know, and does nothing with it', async () => {
      const stranger = fake.razorpayOrderMadeOutsideKataar(500);

      expect((await driver.deliver(fake.razorpayPays(stranger))).statusCode).toBe(200);
    });

    it('answers 404 for a provider it does not know', async () => {
      const res = await testApp.http.inject({
        method: 'POST',
        url: '/v1/webhooks/paypal',
        payload: '{}',
        headers: { 'content-type': 'application/json' },
      });
      expect(res.statusCode).toBe(404);
    });
  });

  // --- access ---

  describe('access', () => {
    it('lets support read a checkout but not start one', async () => {
      const { checkout } = await driver.openCheckout();
      const member = await inviteMember(testApp, organizer, 'support');
      const anotherHold = await driver.heldSeats(await driver.theatre(), 1);

      expect((await member.request('GET', `/v1/checkouts/${checkout.id}`)).statusCode).toBe(200);
      expect(
        (
          await member.request('POST', `/v1/holds/${anotherHold.id}/checkout`, {
            body: { provider: 'razorpay' },
          })
        ).statusCode,
      ).toBe(403);
    });

    it("hides one organization's checkouts and holds from another", async () => {
      const { checkout, hold } = await driver.openCheckout();
      const other = await createOrganizer(testApp, 'checkout-other');

      expect((await other.api('GET', `/v1/checkouts/${checkout.id}`)).statusCode).toBe(404);
      expect(
        (await other.api('POST', `/v1/holds/${hold.id}/checkout`, { provider: 'razorpay' }))
          .statusCode,
      ).toBe(404);
      expect((await other.api('GET', `/v1/checkouts/${randomUUID()}`)).statusCode).toBe(404);
    });
  });
});
