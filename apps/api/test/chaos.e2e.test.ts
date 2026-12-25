import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { EventCancellation, Json } from '@kataar/shared';
import { ENV, type Env } from '@/config/env.js';
import {
  type Checkout,
  CheckoutDriver,
  eventually,
  fakeProviderEnv,
  HOLD_TTL_SECONDS,
  ledgerFor,
  orderRefOf,
} from '@test/checkout-driver.js';
import { FakePaymentProviders, type WebhookDelivery } from '@test/fakes/payment-providers.js';
import { type PublishedEvent, publishedEvent, standingClub } from '@test/fixtures.js';
import {
  createOrganizer,
  createTestApp,
  type Organizer,
  ownerQuery,
  type TestApp,
  testEnv,
} from '@test/support.js';

// Chaos: what providers and machines really do to a checkout. Webhooks arrive twice, late, out of order and all at
// once; processes die mid-flight. Whatever happens, every payment must end as exactly one booking or exactly one
// refund, and the ledger must say so.

const apiDir = fileURLToPath(new URL('..', import.meta.url));
const buildDir = `${apiDir}node_modules/.cache/kataar-chaos-build`;

/** How many orders the cancelled event has. Once in a while with more: `CHAOS_ORDERS=1000`, and the numbers go to docs/benchmarks. */
const ORDERS = Number(process.env.CHAOS_ORDERS ?? 60);
/** Ten are given back in a second, and the rest is for the restart and the outage. */
const ALL_BACK_MS = ORDERS * 200 + 60_000;

let fake: FakePaymentProviders;
let testApp: TestApp;
let organizer: Organizer;
let driver: CheckoutDriver;

beforeAll(async () => {
  fake = await FakePaymentProviders.start();
  testApp = await createTestApp([], fakeProviderEnv(fake));
  organizer = await createOrganizer(testApp, 'chaos');
  driver = new CheckoutDriver(testApp, organizer, fake);
  // The production build, as a deployment runs it.
  execFileSync(
    'pnpm',
    [
      'exec',
      'swc',
      'src',
      '-d',
      buildDir,
      '--strip-leading-paths',
      '--delete-dir-on-start',
      '--ignore',
      '**/*.spec.ts',
    ],
    {
      cwd: apiDir,
      stdio: 'ignore',
    },
  );
});

afterAll(async () => {
  await testApp.app.close();
  await fake.close();
});

/**
 * Checks every money invariant for these checkouts: no payment refunded twice, at most one payment kept per checkout
 * (no double charge), a kept payment always has its booking and sale entry, money without a booking is always
 * refunded in full, and every account nets to what was kept.
 */
const expectMoneyAccountedFor = async (checkouts: Checkout[]): Promise<void> => {
  for (const { id } of checkouts) {
    const checkout = await driver.getCheckout(id);
    const payments = driver.paymentIdsOf(orderRefOf(checkout));
    const refundsAtProvider = payments.map((paymentId) => fake.refundsOf(paymentId).length);
    const ledger = await ledgerFor(id, ...checkout.refunds.map((refund) => refund.id));
    const sold = checkout.status === 'completed';

    const actual = {
      paymentsRefundedTwice: refundsAtProvider.filter((count) => count > 1).length,
      refundsSettled: checkout.refunds.every((refund) => refund.status === 'succeeded'),
      refundsMatchProvider:
        checkout.refunds.length === refundsAtProvider.filter((count) => count > 0).length,
      paymentsKept: refundsAtProvider.filter((count) => count === 0).length,
      // A booking a refund cancelled has its seats back on sale.
      liveBooking: checkout.bookingId !== null && (await cancelledAt(checkout.bookingId)) === null,
      gatewayClearing: ledger.gateway_clearing ?? 0,
      owedToBuyers: ledger.refunds_payable ?? 0,
      everyAccountZero: Object.values(ledger).every((balance) => balance === 0),
    };
    expect(actual, `${checkout.provider} checkout ${id}, ${checkout.status}`).toEqual({
      paymentsRefundedTwice: 0,
      refundsSettled: true,
      refundsMatchProvider: true,
      paymentsKept: sold ? 1 : 0,
      liveBooking: sold,
      gatewayClearing: sold ? checkout.amountMinor : 0,
      owedToBuyers: 0,
      everyAccountZero: !sold,
    });
  }
  const [total] = await ownerQuery<{ sum: string | null }>(
    'select sum(amount_minor) from ledger_lines',
  );
  expect(Number(total?.sum ?? 0)).toBe(0);
};

const cancelledAt = async (bookingId: string) =>
  (
    await ownerQuery<{ cancelled_at: Date | null }>(
      'select cancelled_at from bookings where id = $1',
      [bookingId],
    )
  )[0]?.cancelled_at ?? null;

/** Small seeded generator, so a failing storm can be replayed exactly. */
const seeded = (seed: number): (() => number) => {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
};

const shuffle = <T>(items: T[], random: () => number): T[] =>
  items
    .map((item) => ({ item, key: random() }))
    .toSorted((a, b) => a.key - b.key)
    .map(({ item }) => item);

/** Delivers in concurrent waves of eight, as a provider's workers do. */
const deliverAll = async (
  deliveries: WebhookDelivery[],
  send: (delivery: WebhookDelivery) => Promise<unknown>,
): Promise<void> => {
  for (let i = 0; i < deliveries.length; i += 8) {
    await Promise.all(deliveries.slice(i, i + 8).map(send));
  }
};

/** Delivers Razorpay's settlement webhook for every refund still pending there, until none is left. */
const settleRazorpayRefunds = async (): Promise<void> => {
  await eventually(async () => {
    const pending = [...fake.refunds.values()].filter((refund) => refund.status === 'pending');
    await Promise.all(
      pending.map((refund) => driver.deliver(fake.razorpayRefundSettles(refund.id))),
    );
    return pending.length === 0;
  });
};

describe('a process killed mid-flight', () => {
  /** The API as a separate process, so it can be killed the hard way. */
  class ApiProcess {
    private constructor(
      readonly url: string,
      private readonly child: ChildProcess,
      readonly output: string[],
    ) {}

    static async start(executorId: string): Promise<ApiProcess> {
      const port = await freePort();
      // The test app's own workflow schema: the processes of one deployment share it.
      const env = {
        ...testEnv(),
        ...fakeProviderEnv(fake),
        DBOS_SCHEMA: testApp.app.get<Env>(ENV).DBOS_SCHEMA,
        PORT: port,
        API_URL: `http://127.0.0.1:${port}`,
      };
      const child = spawn(process.execPath, [`${buildDir}/main.js`], {
        cwd: apiDir,
        env: {
          ...process.env,
          ...Object.fromEntries(Object.entries(env).map(([name, value]) => [name, String(value)])),
          DBOS__VMID: executorId,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const output: string[] = [];
      child.stdout?.on('data', (chunk: Buffer) => output.push(chunk.toString()));
      child.stderr?.on('data', (chunk: Buffer) => output.push(chunk.toString()));
      const api = new ApiProcess(`http://127.0.0.1:${port}`, child, output);
      const ready = await eventually(() => api.healthy());
      if (!ready) {
        throw new Error(`The API did not start:\n${output.join('')}`);
      }
      return api;
    }

    healthy = () =>
      fetch(`${this.url}/healthz`).then(
        (res) => res.ok,
        () => false,
      );

    deliver = (delivery: WebhookDelivery) =>
      fetch(`${this.url}/v1/webhooks/${delivery.provider}`, {
        method: 'POST',
        headers: delivery.headers,
        body: delivery.body,
      }).catch((error: unknown) => error);

    /** As the organizer's software, or as somebody who is signed in. */
    request = (
      method: string,
      path: string,
      headers: Record<string, string> = { authorization: `Bearer ${organizer.apiKey}` },
    ) => fetch(`${this.url}${path}`, { method, headers });

    /** SIGKILL: no shutdown hooks, no finally blocks, open transactions abandoned mid-statement. */
    async kill(): Promise<void> {
      const exited = new Promise((resolve) => this.child.once('exit', resolve));
      this.child.kill('SIGKILL');
      await exited;
    }

    async stop(): Promise<void> {
      if (this.child.exitCode !== null) {
        return;
      }
      const exited = new Promise((resolve) => this.child.once('exit', resolve));
      this.child.kill('SIGTERM');
      await exited;
    }
  }

  /** One place on the floor, paid for through Stripe. */
  const soldOnTheFloor = async (event: PublishedEvent): Promise<Checkout> => {
    const generalAdmission = [{ sectionId: event.venue.sections[0]!.id, quantity: 1 }];
    const hold = (
      await organizer.api('POST', `/v1/events/${event.event.id}/holds`, { generalAdmission })
    ).json<{ id: string }>();
    const checkout = (await driver.startCheckout(hold.id, 'stripe')).json<Checkout>();
    await driver.deliver(driver.buyerPays(checkout));
    return driver.settled(checkout.id, ({ status }) => status === 'completed');
  };

  it('finishes a refund exactly once after the process running it is killed during a provider outage', async () => {
    const { event, checkout, paymentId } = await driver.soldCheckout('stripe');
    const executorId = `chaos-${randomUUID()}`;
    fake.failNext(503, 1000);
    const doomed = await ApiProcess.start(executorId);

    const accepted = await doomed.request('POST', `/v1/checkouts/${checkout.id}/refund`);
    await eventually(() => fake.calls.filter((call) => call.path === '/v1/refunds').length >= 2);
    await doomed.kill();
    fake.clearFailures();
    // The replacement process has the same executor id, so it recovers the dead one's workflows on start.
    const replacement = await ApiProcess.start(executorId);
    const refunded = await driver.settled(checkout.id, (current) => current.status === 'refunded');
    await replacement.stop();

    expect(accepted.status).toBe(202);
    expect(refunded.refunds).toMatchObject([{ status: 'succeeded' }]);
    expect(fake.refundsOf(paymentId)).toHaveLength(1);
    expect(await driver.availableIn(event.event.id)).toBe(10);
    await expectMoneyAccountedFor([refunded]);
  });

  it(
    `gives ${ORDERS} orders of a cancelled event back once each, though it is asked twice, dies on the way, and the provider refuses some and is down for a while`,
    async () => {
      const event = await publishedEvent(organizer.api, standingClub(ORDERS + 40));
      const { id } = event.event;
      const sold: Checkout[] = [];
      while (sold.length < ORDERS) {
        sold.push(
          ...(await Promise.all(
            Array.from({ length: Math.min(6, ORDERS - sold.length) }, () => soldOnTheFloor(event)),
          )),
        );
      }
      const executorId = `chaos-${randomUUID()}`;
      const doomed = await ApiProcess.start(executorId);
      fake.failNext(400, 4);
      fake.failNext(503, 10);

      const standing = async () =>
        Number(
          (
            await ownerQuery<{ count: string }>(
              'select count(*) from bookings where event_id = $1 and cancelled_at is null',
              [id],
            )
          )[0]!.count,
        );
      const cancel = () =>
        doomed.request('POST', `/v1/events/${id}/cancel`, organizer.owner.headers);
      const askedAt = Date.now();
      expect((await Promise.all([cancel(), cancel()])).map(({ status }) => status)).toEqual([
        202, 202,
      ]);
      await eventually(standing, (left) => left <= ORDERS * 0.75, ALL_BACK_MS);
      await doomed.kill();
      const left = await standing();
      expect(left).toBeGreaterThan(ORDERS / 2);

      const replacement = await ApiProcess.start(executorId);
      await eventually(standing, (still) => still <= ORDERS / 2, ALL_BACK_MS);
      // It says nothing but this to half of those that are left, and is asked again
      fake.failNext(503, ORDERS / 4);
      const progress = async () =>
        (await organizer.api('GET', `/v1/events/${id}/cancellation`)).json<
          Json<EventCancellation>
        >().refunds;
      const halfway = await eventually(progress, ({ underway }) => underway === 0, ALL_BACK_MS);
      expect(halfway).toEqual({ total: ORDERS, refunded: ORDERS - 4, underway: 0, refused: 4 });

      // The organizer tries those again that the provider has refused
      const again = await replacement.request('POST', `/v1/events/${id}/refunds/retry`);
      expect([again.status, await again.json()]).toEqual([202, { refunds: 4 }]);
      expect(await eventually(progress, ({ refunded }) => refunded === ORDERS)).toEqual({
        total: ORDERS,
        refunded: ORDERS,
        underway: 0,
        refused: 0,
      });
      const seconds = Math.round((Date.now() - askedAt) / 1000);
      await replacement.stop();

      expect(
        await ownerQuery(
          "select 1 from audit_events where action = 'event.cancelled' and target_id = $1",
          [id],
        ),
      ).toHaveLength(1);
      await expectMoneyAccountedFor(sold);
      process.stdout.write(
        `${ORDERS} orders given back in ${seconds} s, with ${left} left when the process was killed\n`,
      );
    },
    120_000 + ORDERS * 1_500,
  );

  it('settles every payment exactly once when the process is killed in the middle of a burst of webhooks', async () => {
    const opened = await Promise.all(
      Array.from({ length: 12 }, () => driver.openCheckout('razorpay')),
    );
    const deliveries = opened.map(({ checkout }) => driver.buyerPays(checkout));
    const doomed = await ApiProcess.start(`chaos-${randomUUID()}`);

    const burst = Promise.all(deliveries.map((delivery) => doomed.deliver(delivery)));
    await eventually(async () => {
      const [row] = await ownerQuery<{ count: string }>(
        'select count(*) from checkouts where status = $1 and id = any($2::uuid[])',
        ['completed', opened.map(({ checkout }) => checkout.id)],
      );
      return Number(row?.count) > 0;
    });
    await doomed.kill();
    await burst;
    // Unacknowledged webhooks are delivered again, by the provider, to whichever process is up.
    const replacement = await ApiProcess.start(`chaos-${randomUUID()}`);
    await deliverAll(deliveries, replacement.deliver);
    await replacement.stop();

    const checkouts = await Promise.all(
      opened.map(({ checkout }) => driver.getCheckout(checkout.id)),
    );
    expect(checkouts.map((checkout) => checkout.status)).toEqual(opened.map(() => 'completed'));
    await expectMoneyAccountedFor(checkouts);
  });
});

describe('webhook storms', () => {
  type Fate = 'pays' | 'pays_twice' | 'fails_then_pays' | 'pays_late' | 'abandons';
  const FATES: Fate[] = ['pays', 'pays_twice', 'fails_then_pays', 'pays_late', 'abandons'];

  it.each([1, 2, 3])(
    'seed %i: duplicated, shuffled, concurrent, late and out-of-order webhooks leave every payment booked once or refunded once',
    async (seed) => {
      const random = seeded(seed);
      const pick = <T>(items: T[]): T => items[Math.floor(random() * items.length)] as T;
      const opened = await Promise.all(
        Array.from({ length: 15 }, () =>
          driver.openCheckout(pick(['razorpay', 'stripe'] as const)),
        ),
      );
      const fates = opened.map(() => pick(FATES));
      const failureOf = (checkout: Checkout) =>
        checkout.provider === 'razorpay'
          ? fake.razorpayPaymentFails(orderRefOf(checkout))
          : fake.stripePaymentFails(orderRefOf(checkout), testApp.clock.now());

      // While the holds are active: payments, failures and duplicates, shuffled and concurrent.
      const onTime: WebhookDelivery[] = [];
      opened.forEach(({ checkout }, index) => {
        switch (fates[index]) {
          case 'pays':
            onTime.push(driver.buyerPays(checkout));
            break;
          case 'pays_twice':
            onTime.push(driver.buyerPays(checkout), driver.buyerPays(checkout));
            break;
          case 'fails_then_pays':
            onTime.push(failureOf(checkout), driver.buyerPays(checkout));
            break;
          case 'pays_late':
          case 'abandons':
            break;
        }
      });
      const duplicated = onTime.flatMap((delivery) =>
        Array.from({ length: 1 + Math.floor(random() * 3) }, () => delivery),
      );
      await deliverAll(shuffle(duplicated, random), driver.deliver);

      // After every hold has expired: late payments, plus stale redeliveries of everything above, out of order.
      testApp.clock.advance(HOLD_TTL_SECONDS + 1);
      const late = opened.flatMap(({ checkout }, index) =>
        fates[index] === 'pays_late' ? [driver.buyerPays(checkout)] : [],
      );
      const stale = onTime
        .filter(() => random() < 0.5)
        .map((delivery) => fake.resignedAt(delivery, testApp.clock.now()));
      await deliverAll(shuffle([...late, ...late, ...stale], random), driver.deliver);
      await settleRazorpayRefunds();

      const checkouts = await Promise.all(
        opened.map(({ checkout }) =>
          driver.settled(checkout.id, (current) =>
            current.refunds.every((refund) => refund.status !== 'pending'),
          ),
        ),
      );
      opened.forEach(({ checkout }, index) => {
        const expected = {
          pays: 'completed',
          pays_twice: 'completed',
          fails_then_pays: 'completed',
          pays_late: 'refunded',
          abandons: 'expired',
        }[fates[index] ?? 'abandons'];
        expect(checkouts[index]?.status, `${checkout.provider} checkout that ${fates[index]}`).toBe(
          expected,
        );
      });
      await expectMoneyAccountedFor(checkouts);
    },
  );
});

const freePort = (): Promise<number> => {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => resolve(typeof address === 'object' && address ? address.port : 0));
    });
  });
};
