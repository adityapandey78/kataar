import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import type { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Producer, stringSerializers } from '@platformatic/kafka';
import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BOOKING_EVENTS_TOPIC } from '../src/common/events/domain-events.js';
import { type MailMessage, MailService } from '../src/common/mail/mail.service.js';
import { ENV } from '../src/config/env.js';
import { WorkerModule } from '../src/worker/worker.module.js';
import { type Checkout, CheckoutDriver, eventually, fakeProviderEnv, HOLD_TTL_SECONDS } from './checkout-driver.js';
import { FakePaymentProviders } from './fakes/payment-providers.js';
import { CapturedMail, createOrganizer, createTestApp, type Organizer, ownerQuery, signInBuyer, type TestApp, testEnv, uniqueEmail } from './support.js';

/** Fails the first sends to an address, as a mail server does during an outage or for an unknown mailbox. */
class FlakyMail extends CapturedMail {
  readonly failures = new Map<string, Error[]>();
  attempts = 0;

  override send(message: MailMessage): Promise<void> {
    this.attempts++;
    const failure = this.failures.get(message.to)?.shift();
    return failure ? Promise.reject(failure) : super.send(message);
  }

  to = (email: string) => this.sent.filter((message) => message.to === email).map((message) => message.subject);
}

const freePort = () =>
  new Promise<number>((resolve) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => resolve(typeof address === 'object' && address ? address.port : 0));
    });
  });

/** Kafka tells clients which address to use, so the host port must be known before it starts. */
async function startKafka(): Promise<{ container: StartedTestContainer; broker: string }> {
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
}

const outboxOf = (orgId: string) => ownerQuery('select id from outbox_events where org_id = $1', [orgId]);

describe('worker: outbox to Kafka to email', () => {
  let kafka: Awaited<ReturnType<typeof startKafka>>;
  let fake: FakePaymentProviders;
  let t: TestApp;
  let organizer: Organizer;
  let driver: CheckoutDriver;
  let earlyBuyer: string;
  const mail = new FlakyMail();
  const workers: INestApplicationContext[] = [];

  const startWorker = async (broker = kafka.broker) => {
    const moduleRef = await Test.createTestingModule({ imports: [WorkerModule] })
      .overrideProvider(ENV)
      .useValue({ ...testEnv(), KAFKA_BROKERS: [broker] })
      .overrideProvider(MailService)
      .useValue(mail)
      .compile();
    const worker = await moduleRef.init();
    workers.push(worker);
    return worker;
  };

  /** A buyer with two standing tickets, paid for. */
  const purchase = async (email = uniqueEmail('buyer'), { late = false } = {}) => {
    const buyer = await signInBuyer(t, email);
    const onSale = await driver.theatre();
    const store = `/v1/store/${organizer.slug}`;
    const generalAdmission = [{ sectionId: onSale.venue.sections[1]?.id, quantity: 2 }];
    const hold = (await buyer.request('POST', `${store}/events/${onSale.event.id}/holds`, { body: { generalAdmission } })).json<{ id: string }>();
    const checkout = (await buyer.request('POST', `${store}/holds/${hold.id}/checkout`, { body: { provider: 'razorpay' } })).json<Checkout>();
    if (late) t.clock.advance(HOLD_TTL_SECONDS + 1);
    await driver.deliver(driver.buyerPays(checkout));
    return { email, checkout: await driver.getCheckout(checkout.id) };
  };
  const drained = () => eventually(async () => (await outboxOf(organizer.orgId)).length === 0);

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
    expect(text).toContain('2 x Floor');
    expect(text).toContain(`/${organizer.slug}/tickets`);
  });

  it('emails once when Kafka delivers the same event again, and skips messages it cannot read', async () => {
    const { email, checkout } = await purchase();
    await eventually(() => mail.to(email).length > 0);
    const [processed] = await ownerQuery<{ event_id: string }>('select event_id from processed_events order by processed_at desc limit 1');
    const event = { id: processed?.event_id, orgId: organizer.orgId, type: 'booking.confirmed', bookingId: checkout.bookingId };

    const producer = new Producer({ clientId: 'test', bootstrapBrokers: [kafka.broker], serializers: stringSerializers });
    const marker = { ...event, id: randomUUID() };
    const key = checkout.bookingId ?? '';
    await producer.send({
      messages: [JSON.stringify(event), 'not json', '{"type":"other"}', JSON.stringify(marker)].map((value) => ({ topic: BOOKING_EVENTS_TOPIC, key, value })),
    });
    await producer.close();

    // The marker is a new event for the same booking: once its email is out, everything before it was handled.
    await eventually(() => mail.to(email).length > 1);
    expect(mail.to(email)).toHaveLength(2);
  });

  it('keeps trying while the mail server is down', async () => {
    const email = uniqueEmail('patient');
    mail.failures.set(email, [new Error('connect ECONNREFUSED'), new Error('connect ECONNREFUSED')]);
    await purchase(email);

    await eventually(() => mail.to(email).length > 0);
    expect(mail.to(email)).toHaveLength(1);
  });

  it('gives up on an address the mail server refuses for good, without holding up other buyers', async () => {
    const refused = uniqueEmail('nobody');
    mail.failures.set(refused, [Object.assign(new Error('550 no such user'), { responseCode: 550, command: 'RCPT TO' })]);
    await purchase(refused);
    const { email } = await purchase();

    await eventually(() => mail.to(email).length > 0);
    await eventually(() => mail.failures.get(refused)?.length === 0);
    expect(mail.to(refused)).toEqual([]);
    expect(mail.to(email)).toHaveLength(1);
  });

  it('waits out a refused login to the mail server, which is an outage and not a bad address', async () => {
    const email = uniqueEmail('rotated');
    mail.failures.set(email, [Object.assign(new Error('535 bad credentials'), { responseCode: 535, command: 'AUTH PLAIN' })]);
    await purchase(email);

    await eventually(() => mail.to(email).length > 0);
    expect(mail.to(email)).toHaveLength(1);
  });

  it('stops trying a full mailbox after a few attempts, so other buyers get theirs', async () => {
    const full = uniqueEmail('full');
    const mailboxFull = Object.assign(new Error('452 mailbox full'), { responseCode: 452, command: 'RCPT TO' });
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
    expect(mail.to(email)).toEqual(['Your tickets for Opening Night', 'Your booking for Opening Night was cancelled']);
  });

  it('never announces a sale that was rolled back', async () => {
    const { email, checkout } = await purchase(undefined, { late: true });
    expect(checkout.bookingId).toBeNull();
    await drained();

    expect(mail.to(email)).toEqual([]);
  });

  it('publishes box office sales but writes to nobody', async () => {
    const attemptsBefore = mail.attempts;
    const hold = await driver.heldSeats(await driver.theatre());
    const booking = (await organizer.api('POST', `/v1/holds/${hold.id}/confirm`)).json<{ id: string }>();
    expect(booking.id).toBeTruthy();
    await drained();

    expect(mail.attempts).toBe(attemptsBefore);
  });
});
