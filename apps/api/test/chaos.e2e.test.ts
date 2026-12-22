import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ENV, type Env } from '@/config/env.js';
import { type Checkout, CheckoutDriver, eventually, fakeProviderEnv, HOLD_TTL_SECONDS, ledgerFor, orderRefOf } from '@test/checkout-driver.js';
import { FakePaymentProviders, type WebhookDelivery } from '@test/fakes/payment-providers.js';
import { createOrganizer, createTestApp, type Organizer, ownerQuery, type TestApp, testEnv } from '@test/support.js';

// Chaos: what providers and machines really do to a checkout. Webhooks arrive twice, late, out of order and all at
// once; processes die mid-flight. Whatever happens, every payment must end as exactly one booking or exactly one
// refund, and the ledger must say so.

const apiDir = fileURLToPath(new URL('..', import.meta.url));
const buildDir = `${apiDir}node_modules/.cache/kataar-chaos-build`;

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
  execFileSync('pnpm', ['exec', 'swc', 'src', '-d', buildDir, '--strip-leading-paths', '--delete-dir-on-start', '--ignore', '**/*.spec.ts'], {
    cwd: apiDir,
    stdio: 'ignore',
  });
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
async function expectMoneyAccountedFor(checkouts: Checkout[]): Promise<void> {
  for (const { id } of checkouts) {
    const checkout = await driver.getCheckout(id);
    const payments = driver.paymentIdsOf(orderRefOf(checkout));
    const refundsAtProvider = payments.map((paymentId) => fake.refundsOf(paymentId).length);
    const ledger = await ledgerFor(id, ...checkout.refunds.map((refund) => refund.id));
    const sold = checkout.status === 'completed';

    const actual = {
      paymentsRefundedTwice: refundsAtProvider.filter((count) => count > 1).length,
      refundsSettled: checkout.refunds.every((refund) => refund.status === 'succeeded'),
      refundsMatchProvider: checkout.refunds.length === refundsAtProvider.filter((count) => count > 0).length,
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
  const [total] = await ownerQuery<{ sum: string | null }>('select sum(amount_minor) from ledger_lines');
  expect(Number(total?.sum ?? 0)).toBe(0);
}

const cancelledAt = async (bookingId: string) =>
  (await ownerQuery<{ cancelled_at: Date | null }>('select cancelled_at from bookings where id = $1', [bookingId]))[0]?.cancelled_at ?? null;

/** Small seeded generator, so a failing storm can be replayed exactly. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const shuffle = <T>(items: T[], random: () => number): T[] =>
  items
    .map((item) => ({ item, key: random() }))
    .toSorted((a, b) => a.key - b.key)
    .map(({ item }) => item);

/** Delivers in concurrent waves of eight, as a provider's workers do. */
async function deliverAll(deliveries: WebhookDelivery[], send: (delivery: WebhookDelivery) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < deliveries.length; i += 8) await Promise.all(deliveries.slice(i, i + 8).map(send));
}

/** Delivers Razorpay's settlement webhook for every refund still pending there, until none is left. */
async function settleRazorpayRefunds(): Promise<void> {
  await eventually(async () => {
    const pending = [...fake.refunds.values()].filter((refund) => refund.status === 'pending');
    await Promise.all(pending.map((refund) => driver.deliver(fake.razorpayRefundSettles(refund.id))));
    return pending.length === 0;
  });
}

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
      const env = { ...testEnv(), ...fakeProviderEnv(fake), DBOS_SCHEMA: testApp.app.get<Env>(ENV).DBOS_SCHEMA, PORT: port, API_URL: `http://127.0.0.1:${port}` };
      const child = spawn(process.execPath, [`${buildDir}/main.js`], {
        cwd: apiDir,
        env: { ...process.env, ...Object.fromEntries(Object.entries(env).map(([name, value]) => [name, String(value)])), DBOS__VMID: executorId },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const output: string[] = [];
      child.stdout?.on('data', (chunk: Buffer) => output.push(chunk.toString()));
      child.stderr?.on('data', (chunk: Buffer) => output.push(chunk.toString()));
      const api = new ApiProcess(`http://127.0.0.1:${port}`, child, output);
      const ready = await eventually(() => api.healthy());
      if (!ready) throw new Error(`The API did not start:\n${output.join('')}`);
      return api;
    }

    healthy = () =>
      fetch(`${this.url}/healthz`).then(
        (res) => res.ok,
        () => false,
      );

    deliver = (delivery: WebhookDelivery) =>
      fetch(`${this.url}/v1/webhooks/${delivery.provider}`, { method: 'POST', headers: delivery.headers, body: delivery.body }).catch(
        (error: unknown) => error,
      );

    request = (method: string, path: string) =>
      fetch(`${this.url}${path}`, { method, headers: { authorization: `Bearer ${organizer.apiKey}` } });

    /** SIGKILL: no shutdown hooks, no finally blocks, open transactions abandoned mid-statement. */
    async kill(): Promise<void> {
      const exited = new Promise((resolve) => this.child.once('exit', resolve));
      this.child.kill('SIGKILL');
      await exited;
    }

    async stop(): Promise<void> {
      if (this.child.exitCode !== null) return;
      const exited = new Promise((resolve) => this.child.once('exit', resolve));
      this.child.kill('SIGTERM');
      await exited;
    }
  }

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

  it('settles every payment exactly once when the process is killed in the middle of a burst of webhooks', async () => {
    const opened = await Promise.all(Array.from({ length: 12 }, () => driver.openCheckout('razorpay')));
    const deliveries = opened.map(({ checkout }) => driver.buyerPays(checkout));
    const doomed = await ApiProcess.start(`chaos-${randomUUID()}`);

    const burst = Promise.all(deliveries.map((delivery) => doomed.deliver(delivery)));
    await eventually(async () => {
      const [row] = await ownerQuery<{ count: string }>('select count(*) from checkouts where status = $1 and id = any($2::uuid[])', [
        'completed',
        opened.map(({ checkout }) => checkout.id),
      ]);
      return Number(row?.count) > 0;
    });
    await doomed.kill();
    await burst;
    // Unacknowledged webhooks are delivered again, by the provider, to whichever process is up.
    const replacement = await ApiProcess.start(`chaos-${randomUUID()}`);
    await deliverAll(deliveries, replacement.deliver);
    await replacement.stop();

    const checkouts = await Promise.all(opened.map(({ checkout }) => driver.getCheckout(checkout.id)));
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
        Array.from({ length: 15 }, () => driver.openCheckout(pick(['razorpay', 'stripe'] as const))),
      );
      const fates = opened.map(() => pick(FATES));
      const failureOf = (checkout: Checkout) =>
        checkout.provider === 'razorpay' ? fake.razorpayPaymentFails(orderRefOf(checkout)) : fake.stripePaymentFails(orderRefOf(checkout), testApp.clock.now());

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
      const duplicated = onTime.flatMap((delivery) => Array.from({ length: 1 + Math.floor(random() * 3) }, () => delivery));
      await deliverAll(shuffle(duplicated, random), driver.deliver);

      // After every hold has expired: late payments, plus stale redeliveries of everything above, out of order.
      testApp.clock.advance(HOLD_TTL_SECONDS + 1);
      const late = opened.flatMap(({ checkout }, index) => (fates[index] === 'pays_late' ? [driver.buyerPays(checkout)] : []));
      const stale = onTime.filter(() => random() < 0.5).map((delivery) => fake.resignedAt(delivery, testApp.clock.now()));
      await deliverAll(shuffle([...late, ...late, ...stale], random), driver.deliver);
      await settleRazorpayRefunds();

      const checkouts = await Promise.all(
        opened.map(({ checkout }) => driver.settled(checkout.id, (current) => current.refunds.every((refund) => refund.status !== 'pending'))),
      );
      opened.forEach(({ checkout }, index) => {
        const expected = { pays: 'completed', pays_twice: 'completed', fails_then_pays: 'completed', pays_late: 'refunded', abandons: 'expired' }[
          fates[index] ?? 'abandons'
        ];
        expect(checkouts[index]?.status, `${checkout.provider} checkout that ${fates[index]}`).toBe(expected);
      });
      await expectMoneyAccountedFor(checkouts);
    },
  );
});

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => resolve(typeof address === 'object' && address ? address.port : 0));
    });
  });
}
