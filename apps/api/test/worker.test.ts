import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import type { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Producer, stringSerializers } from '@platformatic/kafka';
import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Json, NewWebhook, WebhookDeliveries, WebhookMessage } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { BOOKING_EVENTS_TOPIC } from '@/common/events/domain-events.js';
import { MailService } from '@/common/mail/mail.service.js';
import { signedHeaders } from '@/common/webhooks/signature.js';
import { ENV } from '@/config/env.js';
import { WebhookTransport } from '@/worker/services/webhook-transport.js';
import { WorkerModule } from '@/worker/worker.module.js';
import {
  type Checkout,
  CheckoutDriver,
  eventually,
  fakeProviderEnv,
  HOLD_TTL_SECONDS,
} from '@test/checkout-driver.js';
import { FakePaymentProviders } from '@test/fakes/payment-providers.js';
import { type PublishedEvent, publishedEvent, smallTheatre } from '@test/fixtures.js';
import {
  createOrganizer,
  createTestApp,
  FlakyMail,
  type Organizer,
  ownerQuery,
  signInWithCode,
  type TestApp,
  testEnv,
  uniqueEmail,
} from '@test/support.js';

/** An organizer's software: answers each address with the statuses given to it, then with 200. */
class Receiver {
  readonly answers = new Map<string, (number | null)[]>();
  /** Addresses that take the message and then say nothing, until these are settled. */
  readonly silent = new Map<string, Promise<number>>();
  readonly got: { url: string; headers: Record<string, string>; message: Json<WebhookMessage> }[] =
    [];

  post(url: string, headers: Record<string, string>, body: string): Promise<number | null> {
    this.got.push({ url, headers, message: JSON.parse(body) as Json<WebhookMessage> });
    const next = this.answers.get(url)?.shift();
    return this.silent.get(url) ?? Promise.resolve(next === undefined ? 200 : next);
  }

  at = (url: string) => this.got.filter((request) => request.url === url);
}

const freePort = () =>
  new Promise<number>((resolve) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => resolve(typeof address === 'object' && address ? address.port : 0));
    });
  });

/** Kafka tells clients which address to use, so the host port must be known before it starts. */
const startKafka = async (): Promise<{ container: StartedTestContainer; broker: string }> => {
  const port = await freePort();
  const container = await new GenericContainer('apache/kafka:4.0.0')
    .withExposedPorts({ container: port, host: port })
    .withEnvironment({
      KAFKA_NODE_ID: '1',
      KAFKA_PROCESS_ROLES: 'broker,controller',
      KAFKA_LISTENERS: `PLAINTEXT://:${port},CONTROLLER://:9093`,
      KAFKA_ADVERTISED_LISTENERS: `PLAINTEXT://127.0.0.1:${port}`,
      KAFKA_CONTROLLER_LISTENER_NAMES: 'CONTROLLER',
      KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: 'PLAINTEXT:PLAINTEXT,CONTROLLER:PLAINTEXT',
      KAFKA_CONTROLLER_QUORUM_VOTERS: '1@localhost:9093',
      KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: '1',
      KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS: '0',
    })
    .withWaitStrategy(Wait.forLogMessage(/Kafka Server started/))
    .start();
  return { container, broker: `127.0.0.1:${port}` };
};

const outboxOf = (orgId: string) =>
  ownerQuery('select id from outbox_events where org_id = $1', [orgId]);

describe('worker: outbox to Kafka to email', () => {
  let kafka: Awaited<ReturnType<typeof startKafka>>;
  let fake: FakePaymentProviders;
  let t: TestApp;
  let organizer: Organizer;
  let driver: CheckoutDriver;
  let earlyBuyer: string;
  const mail = new FlakyMail();
  const receiver = new Receiver();
  const workers: INestApplicationContext[] = [];

  const startWorker = async (broker = kafka.broker) => {
    const moduleRef = await Test.createTestingModule({ imports: [WorkerModule] })
      .overrideProvider(ENV)
      .useValue({ ...testEnv(), KAFKA_BROKERS: [broker] })
      .overrideProvider(MailService)
      .useValue(mail)
      .overrideProvider(CLOCK)
      .useValue(t.clock)
      .overrideProvider(WebhookTransport)
      .useValue(receiver)
      .compile();
    const worker = await moduleRef.init();
    workers.push(worker);
    return worker;
  };

  /** A buyer with two standing tickets, paid for. */
  const purchase = async (
    email = uniqueEmail('buyer'),
    { late = false, event }: { late?: boolean; event?: PublishedEvent } = {},
  ) => {
    const buyer = await signInWithCode(t, email);
    const onSale = event ?? (await driver.theatre());
    const gates = onSale.venue.sections.map(({ id }, index) => ({
      name: `Gate ${index + 1}`,
      coordinates: null,
      note: null,
      sectionIds: [id],
    }));
    await organizer.api('PUT', `/v1/venues/${onSale.venue.id}/place`, {
      address: '12 Fort Road',
      coordinates: null,
      gates,
    });
    const store = `/v1/store/${organizer.slug}`;
    const generalAdmission = [{ sectionId: onSale.venue.sections[1]?.id, quantity: 2 }];
    const hold = (
      await buyer.request('POST', `${store}/events/${onSale.event.id}/holds`, {
        body: { generalAdmission },
      })
    ).json<{ id: string }>();
    const checkout = (
      await buyer.request('POST', `${store}/holds/${hold.id}/checkout`, {
        body: { provider: 'razorpay' },
      })
    ).json<Checkout>();
    if (late) {
      t.clock.advance(HOLD_TTL_SECONDS + 1);
    }
    await driver.deliver(driver.buyerPays(checkout));
    return { email, checkout: await driver.getCheckout(checkout.id) };
  };
  const ALL = ['booking.confirmed', 'booking.cancelled'];
  const listen = async (path: string, events = ALL) => {
    const url = `https://hooks.example.com/${path}`;
    const { id, secret } = (
      await organizer.owner.request('POST', '/v1/webhooks', { body: { url, events } })
    ).json<Json<NewWebhook>>();
    return { id, secret, url };
  };
  const deliveriesOf = async (id: string) =>
    (await organizer.owner.request('GET', `/v1/webhooks/${id}/deliveries`)).json<
      Json<WebhookDeliveries>
    >().data;
  const settled = (id: string, state: string) =>
    eventually(async () => (await deliveriesOf(id))[0]?.state === state);
  /** One address at a time, so the sales of one test do not reach the next. */
  const remove = (id: string) => organizer.owner.request('DELETE', `/v1/webhooks/${id}`);
  const drained = () => eventually(async () => (await outboxOf(organizer.orgId)).length === 0);

  /** A later sale's email is out, and events of all sales share one partition's order only per booking, so wait for the outbox too. */
  const afterEverythingSoFar = async () => {
    await drained();
    const { email } = await purchase();
    await eventually(() => mail.to(email).length > 0);
  };

  beforeAll(async () => {
    [kafka, fake] = await Promise.all([startKafka(), FakePaymentProviders.start()]);
    t = await createTestApp([], fakeProviderEnv(fake));
    organizer = await createOrganizer(t, 'worker');
    driver = new CheckoutDriver(t, organizer, fake);
    // Sold while no worker runs; then two start at once, as in a deployment.
    earlyBuyer = (await purchase()).email;
    await Promise.all([startWorker(), startWorker()]);
  });

  afterAll(async () => {
    await Promise.all(workers.map((worker) => worker.close()));
    await t.app.close();
    await fake.close();
    await kafka.container.stop();
  });

  it('emails a sale made while no worker was running, once, with two workers up', async () => {
    await eventually(() => mail.to(earlyBuyer).length > 0);
    await drained();

    expect(mail.to(earlyBuyer)).toEqual(['Your tickets for Opening Night']);
    const text = mail.sent.find((message) => message.to === earlyBuyer)?.text;
    expect(text).toMatch(/^Rang Bhavan, 12 Fort Road$/m);
    expect(text).toMatch(/^2 x Floor\. Enter by Gate 2$/m);
    expect(text).toContain(
      "Paid: ₹2,068.72. That includes Kataar's booking fee of ₹70.72, with GST.",
    );
    expect(text).toContain(`/${organizer.slug}/tickets`);
    const [sold] = await ownerQuery<{ event_id: string }>(
      'select event_id from holds join "user" on "user".id = buyer_id where email = $1',
      [earlyBuyer],
    );
    expect(text).toMatch(
      new RegExp(`/${organizer.slug}/events/${sold!.event_id}/calendar\\.ics$`, 'm'),
    );
  });

  it('emails once when Kafka delivers the same event again, and skips messages it cannot read', async () => {
    const { id: hook } = await listen('twice');
    const { email, checkout } = await purchase();
    await eventually(() => mail.to(email).length > 0);
    const [processed] = await ownerQuery<{ event_id: string }>(
      'select event_id from processed_events order by processed_at desc limit 1',
    );
    const event = {
      id: processed?.event_id,
      orgId: organizer.orgId,
      type: 'booking.confirmed',
      bookingId: checkout.bookingId,
    };

    const producer = new Producer({
      clientId: 'test',
      bootstrapBrokers: [kafka.broker],
      serializers: stringSerializers,
    });
    const marker = { ...event, id: randomUUID() };
    const key = checkout.bookingId ?? '';
    await producer.send({
      messages: [JSON.stringify(event), 'not json', '{"type":"other"}', JSON.stringify(marker)].map(
        (value) => ({ topic: BOOKING_EVENTS_TOPIC, key, value }),
      ),
    });
    await producer.close();

    // The marker is a new event for the same booking: once its email is out, everything before it was handled.
    await eventually(() => mail.to(email).length > 1);
    expect(mail.to(email)).toHaveLength(2);
    await eventually(async () => (await deliveriesOf(hook)).length > 1);
    expect(await deliveriesOf(hook)).toHaveLength(2);
    await remove(hook);
  });

  it('keeps trying while the mail server is down', async () => {
    const email = uniqueEmail('patient');
    mail.failures.set(email, [
      new Error('connect ECONNREFUSED'),
      new Error('connect ECONNREFUSED'),
    ]);
    await purchase(email);

    await eventually(() => mail.to(email).length > 0);
    expect(mail.to(email)).toHaveLength(1);
  });

  it('gives up on an address the mail server refuses for good, without holding up other buyers', async () => {
    const refused = uniqueEmail('nobody');
    mail.failures.set(refused, [
      Object.assign(new Error('550 no such user'), { responseCode: 550, command: 'RCPT TO' }),
    ]);
    await purchase(refused);
    const { email } = await purchase();

    await eventually(() => mail.to(email).length > 0);
    await eventually(() => mail.failures.get(refused)?.length === 0);
    expect(mail.to(refused)).toEqual([]);
    expect(mail.to(email)).toHaveLength(1);
  });

  it('waits out a refused login to the mail server, which is an outage and not a bad address', async () => {
    const email = uniqueEmail('rotated');
    mail.failures.set(email, [
      Object.assign(new Error('535 bad credentials'), { responseCode: 535, command: 'AUTH PLAIN' }),
    ]);
    await purchase(email);

    await eventually(() => mail.to(email).length > 0);
    expect(mail.to(email)).toHaveLength(1);
  });

  it('stops trying a full mailbox after a few attempts, so other buyers get theirs', async () => {
    const full = uniqueEmail('full');
    const mailboxFull = Object.assign(new Error('452 mailbox full'), {
      responseCode: 452,
      command: 'RCPT TO',
    });
    mail.failures.set(full, Array<Error>(100).fill(mailboxFull));
    await purchase(full);
    const { email } = await purchase();

    await eventually(() => mail.to(email).length > 0);
    await drained();
    expect(mail.to(email)).toHaveLength(1);
    await eventually(() => mail.failures.get(full)?.length === 96);
    expect(mail.failures.get(full)).toHaveLength(96);
  });

  it('starts and stops cleanly while Kafka is unreachable', async () => {
    const worker = await startWorker(`127.0.0.1:${await freePort()}`);
    workers.pop();
    await expect(worker.close()).resolves.toBeUndefined();
  });

  it('tells the buyer when their booking is refunded', async () => {
    const { email, checkout } = await purchase();
    await driver.refund(checkout.id);

    await eventually(() => mail.to(email).length === 2);
    expect(mail.to(email)).toEqual([
      'Your tickets for Opening Night',
      'Your order for Opening Night is being refunded',
    ]);
  });

  it('tells everybody once that the event is cancelled, and nobody who had their money back before', async () => {
    const event = await driver.theatre();
    const [one, two, earlier] = [
      await purchase(undefined, { event }),
      await purchase(undefined, { event }),
      await purchase(undefined, { event }),
    ];
    await driver.refund(earlier.checkout.id);
    for (let asked = 0; asked < 2; asked++) {
      expect(
        (await organizer.owner.request('POST', `/v1/events/${event.event.id}/cancel`)).statusCode,
      ).toBe(202);
    }

    await eventually(() => [one, two].every(({ email }) => mail.to(email).length === 2));
    await afterEverythingSoFar();
    const off = expect.stringMatching(/^Opening Night on \d+ \w+ is cancelled$/);
    expect([one, two].map(({ email }) => mail.to(email))).toEqual([
      ['Your tickets for Opening Night', off],
      ['Your tickets for Opening Night', off],
    ]);
    expect(mail.to(earlier.email)).toEqual([
      'Your tickets for Opening Night',
      'Your order for Opening Night is being refunded',
    ]);
  });

  it('tells each of them who gives their money back', async () => {
    // Four for ₹500, which are gone by the time the mails are written
    const paidFor = await publishedEvent(organizer.api, smallTheatre, {}, 99_900, [
      { name: 'Early bird', priceMinor: 50_000, quantity: 4 },
    ]);
    const free = await publishedEvent(organizer.api, smallTheatre, { name: 'Open Mic' }, 0);
    const store = `/v1/store/${organizer.slug}`;
    /** Two places on the floor. */
    const placed = async ({ event, venue }: PublishedEvent) => {
      const email = uniqueEmail('buyer');
      const buyer = await signInWithCode(t, email);
      const { id } = (
        await buyer.request('POST', `${store}/events/${event.id}/holds`, {
          body: { generalAdmission: [{ sectionId: venue.sections[1]!.id, quantity: 2 }] },
        })
      ).json<{ id: string }>();
      return {
        email,
        claim: () => buyer.request('POST', `${store}/holds/${id}/claim`),
        confirm: () => organizer.api('POST', `/v1/holds/${id}/confirm`),
      };
    };
    const [through, atTheDoor, forNothing] = [
      await purchase(undefined, { event: paidFor }),
      await placed(paidFor),
      await placed(free),
    ];
    expect((await atTheDoor.confirm()).statusCode).toBe(200);
    expect((await forNothing.claim()).statusCode).toBe(201);
    for (const { event } of [paidFor, free]) {
      expect(
        (await organizer.owner.request('POST', `/v1/events/${event.id}/cancel`)).statusCode,
      ).toBe(202);
    }

    const words = async (email: string) =>
      (
        await eventually(() =>
          mail.sent.find(({ to, subject }) => to === email && subject.endsWith('is cancelled')),
        )
      )?.text;
    expect(await words(through.email)).toMatch(
      /You get all your money back: ₹1,035\.40 is on its way/,
    );
    expect(await words(atTheDoor.email)).toMatch(
      /You paid \S.* directly, so please ask them for your ₹1,000\.00 back/,
    );
    expect(await words(forNothing.email)).toContain(
      'Your tickets were free, so there is no money to send back.',
    );
  });

  it('never announces a sale that was rolled back', async () => {
    const { email, checkout } = await purchase(undefined, { late: true });
    expect(checkout.bookingId).toBeNull();
    await afterEverythingSoFar();

    expect(mail.to(email)).toEqual([]);
  });

  it('sends a ticket from the box office to the address that was left there, and says where the money is when it is cancelled', async () => {
    const at = uniqueEmail('door');
    const hold = await driver.heldSeats(await driver.theatre());
    await organizer.api('POST', `/v1/holds/${hold.id}/confirm`, { paidBy: 'cash', buyerEmail: at });
    const { reference } = (await organizer.api('GET', `/v1/orders/${hold.id}`)).json<{
      reference: string;
    }>();
    expect((await organizer.api('POST', `/v1/orders/${hold.id}/cancel`)).statusCode).toBe(204);
    await eventually(() => mail.to(at).length === 2);
    await drained();
    expect(mail.to(at)).toEqual([
      'Your tickets for Opening Night',
      'Your order for Opening Night is cancelled',
    ]);
    const [ticket, cancelled] = mail.sent.filter(({ to }) => to === at).map(({ text }) => text);
    expect(ticket).toContain(`Your order number: ${reference}`);
    expect(ticket).toContain('Stalls, row A, seat 1');
    expect(cancelled).toContain('You paid');
  });

  it('publishes box office sales without an address but writes to nobody', async () => {
    const attemptsBefore = mail.attempts;
    const hold = await driver.heldSeats(await driver.theatre());
    const booking = (await organizer.api('POST', `/v1/holds/${hold.id}/confirm`)).json<{
      id: string;
    }>();
    expect(booking.id).toBeTruthy();
    await afterEverythingSoFar();

    expect(mail.attempts).toBe(attemptsBefore + 1);
  });

  describe('webhooks', () => {
    it('tells each address about a sale and its refund, signed, with ids and nothing about the buyer', async () => {
      const both = await listen('both');
      const { email, checkout } = await purchase();
      await eventually(() => receiver.at(both.url).length === 1);
      // Added after the sale, it still hears of the refund
      t.clock.advance(1);
      const cancelled = await listen('cancelled', ['booking.cancelled']);
      await driver.refund(checkout.id);
      await eventually(
        () => receiver.at(both.url).length === 2 && receiver.at(cancelled.url).length === 1,
      );

      const [sold, refunded] = receiver.at(both.url);
      expect(sold!.message).toMatchObject({
        type: 'booking.confirmed',
        data: { bookingId: checkout.bookingId, ticketCount: 2, currency: 'INR' },
      });
      expect(refunded!.message).toMatchObject({
        type: 'booking.cancelled',
        data: sold!.message.data,
      });
      expect(
        (await organizer.api('GET', `/v1/orders/${sold!.message.data.orderId}`)).statusCode,
      ).toBe(200);
      expect(Object.keys(sold!.message.data).toSorted()).toEqual([
        'bookingId',
        'currency',
        'eventId',
        'orderId',
        'ticketCount',
        'totalMinor',
      ]);
      expect(JSON.stringify(receiver.got)).not.toContain(email);
      const { headers, message } = sold!;
      expect(headers).toEqual(
        signedHeaders(
          both.secret,
          message.id,
          JSON.stringify(message),
          new Date(Number(headers['webhook-timestamp']) * 1000),
        ),
      );
      expect(receiver.at(cancelled.url)[0]!.message.id).toBe(refunded!.message.id);
      await settled(both.id, 'delivered');
      await Promise.all([both, cancelled].map(({ id }) => remove(id)));
    });

    it('tries again later when there is no answer or a bad one, with the same id', async () => {
      const { id, url } = await listen('flaky');
      receiver.answers.set(url, [null, 500]);
      await purchase();
      await eventually(async () => (await deliveriesOf(id))[0]?.tries === 1);
      expect(await deliveriesOf(id)).toMatchObject([{ state: 'waiting', responseStatus: null }]);
      t.clock.advance(7);
      await eventually(async () => (await deliveriesOf(id))[0]?.tries === 2);
      expect(await deliveriesOf(id)).toMatchObject([{ state: 'waiting', responseStatus: 500 }]);
      t.clock.advance(25);
      await settled(id, 'delivered');
      expect(await deliveriesOf(id)).toMatchObject([{ tries: 3, responseStatus: 200 }]);
      expect(new Set(receiver.at(url).map(({ message }) => message.id)).size).toBe(1);
      await remove(id);
    });

    it('gives up after three days, and sends it again when asked', async () => {
      const { id, url } = await listen('dead');
      receiver.answers.set(url, [404, 404]);
      await organizer.owner.request('POST', `/v1/webhooks/${id}/test`);
      await eventually(async () => (await deliveriesOf(id))[0]?.tries === 1);
      t.clock.advance(3 * 86_400);
      await settled(id, 'failed');
      const [failed] = await deliveriesOf(id);
      expect(failed).toMatchObject({ event: 'test', tries: 2, responseStatus: 404 });

      await organizer.owner.request('POST', `/v1/webhooks/${id}/deliveries/${failed!.id}/resend`);
      await settled(id, 'delivered');
      expect(await deliveriesOf(id)).toMatchObject([
        { state: 'delivered', tries: 1 },
        { id: failed!.id, state: 'failed' },
      ]);
      expect(new Set(receiver.at(url).map(({ message }) => message.id)).size).toBe(1);
      await remove(id);
    });

    it('leaves room for others while one address hangs, and lets another worker take over after a minute', async () => {
      const [stuck, fine] = [await listen('stuck'), await listen('fine')];
      const { promise: silence, resolve: answer } = Promise.withResolvers<number>();
      receiver.silent.set(stuck.url, silence);
      const many = 120;
      await ownerQuery(
        `with sent as (insert into webhook_deliveries (org_id, endpoint_id, event_id, type, body, created_at)
           select $1, $2, gen_random_uuid(), 'test', '{}', $3 from generate_series(1, $4::int) returning id, org_id, endpoint_id, created_at)
         insert into webhook_queue (delivery_id, org_id, endpoint_id, due_at) select id, org_id, endpoint_id, created_at from sent`,
        [organizer.orgId, stuck.id, t.clock.now(), many],
      );
      try {
        await eventually(() => receiver.at(stuck.url).length >= 40);
        await organizer.owner.request('POST', `/v1/webhooks/${fine.id}/test`);
        await settled(fine.id, 'delivered');

        // Each of the two workers takes 20 at a time while it has fewer than 20 on their way
        const onTheWay = receiver.at(stuck.url).length;
        expect(onTheWay).toBeLessThanOrEqual(2 * 39);
        const later = await ownerQuery(
          'select 1 from webhook_queue where endpoint_id = $1 and due_at > $2',
          [stuck.id, t.clock.now()],
        );
        expect(later).toHaveLength(onTheWay);
      } finally {
        // Or the workers would wait for it when they stop
        receiver.silent.delete(stuck.url);
        answer(200);
      }
      await eventually(
        async () =>
          (await ownerQuery('select 1 from webhook_queue where endpoint_id = $1', [stuck.id]))
            .length === 0,
      );
      expect(receiver.at(stuck.url)).toHaveLength(many);
      await Promise.all([stuck, fine].map(({ id }) => remove(id)));
    });

    it('sends nothing about bookings made while the address was off, then or later', async () => {
      const { id, url } = await listen('off');
      const turn = (enabled: boolean) =>
        organizer.owner.request('PATCH', `/v1/webhooks/${id}`, { body: { enabled } });
      await turn(false);
      await purchase();
      await turn(true);
      const { checkout } = await purchase();
      await eventually(() => receiver.at(url).length > 0);
      await drained();
      expect(receiver.at(url).map(({ message }) => message.data.bookingId)).toEqual([
        checkout.bookingId,
      ]);
      await remove(id);
    });
  });
});
