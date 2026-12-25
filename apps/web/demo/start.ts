// `pnpm demo`: everything `pnpm dev` starts, plus a store full of shows and a test payment window, so the whole way
// from browsing to a ticket can be clicked through without provider keys. Data stays in the local database.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { openLocalDatabase } from '../../api/test/fakes/local-database.ts';
import {
  FAKE_RAZORPAY,
  FakePaymentProviders,
  type WebhookDelivery,
} from '../../api/test/fakes/payment-providers.ts';
import { FakeTurnstile } from '../../api/test/fakes/turnstile.ts';
import { MAIL_URL, PASSWORD, until } from './client.ts';
import { crowd } from './crowd.ts';
import { queue } from './queue.ts';
import {
  ASHA,
  BUYERS,
  eventNamed,
  fillIndia,
  freshen,
  MEERA,
  QUEUE_OPENS_MS,
  seed,
  STORE,
} from './seed.ts';
import { SHOWS } from './shows.ts';

const ROOT = new URL('../../../', import.meta.url);
const PAYMENTS_PORT = 4620;
/** How long the bank takes to send money back. */
const REFUND_MS = 8_000;

// The first file to set a variable wins, so .env.example only fills the gaps
for (const file of ['.env', '.env.example']) {
  if (existsSync(new URL(file, ROOT))) {
    process.loadEnvFile(new URL(file, ROOT));
  }
}
const { API_URL = '', WEB_URL = '' } = process.env;

const fake = await FakePaymentProviders.start();
const turnstile = await FakeTurnstile.start();

/** Serves the window's script, and pays orders by delivering the provider's signed webhook. */
const startPaymentWindow = async (): Promise<void> => {
  const script = readFileSync(new URL('payment-window.js', import.meta.url));
  const server = createServer((request, response) => {
    const orderId = /^\/pay\/(\w+)$/.exec(request.url ?? '')?.[1];
    response.setHeader('access-control-allow-origin', WEB_URL);
    if (request.url === '/checkout.js') {
      return void response.setHeader('content-type', 'text/javascript').end(script);
    }
    if (request.method !== 'POST' || !orderId) {
      return void response.writeHead(404).end();
    }
    pay(orderId).then(
      () => response.end(),
      () => response.writeHead(502).end(),
    );
  });
  await new Promise<void>((resolve) => server.listen(PAYMENTS_PORT, 'localhost', resolve));
};
await startPaymentWindow();
const dev = spawn('pnpm', ['dev'], {
  cwd: ROOT,
  stdio: 'inherit',
  env: {
    ...process.env,
    RAZORPAY_API_URL: fake.url,
    RAZORPAY_KEY_ID: FAKE_RAZORPAY.keyId,
    RAZORPAY_KEY_SECRET: FAKE_RAZORPAY.keySecret,
    RAZORPAY_WEBHOOK_SECRET: FAKE_RAZORPAY.webhookSecret,
    ...turnstile.env,
    NEXT_PUBLIC_DEMO_BUYER_EMAIL: ASHA.email,
    NEXT_PUBLIC_DEMO_ORGANIZER_EMAIL: MEERA.email,
    NEXT_PUBLIC_DEMO_PASSWORD: PASSWORD,
    NEXT_PUBLIC_RAZORPAY_SCRIPT_URL: `http://localhost:${PAYMENTS_PORT}/checkout.js`,
  },
});
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => dev.kill('SIGTERM'));
}
dev.once('exit', (code) => process.exit(code ?? 0));

await until(async () => (await fetch(`${API_URL}/readyz`)).ok);
const db = openLocalDatabase();

/** The fake forgets everything when it stops, and would refuse to refund what was paid before. */
const rememberPayments = async (): Promise<void> => {
  const { rows } = await db.query<{
    id: string | null;
    order: string;
    amount: string;
    currency: string;
    receipt: string;
    at: Date;
  }>(
    `select provider_payment_id as id, provider_order_ref as "order", amount_minor as amount, currency, id as receipt, created_at as at
     from checkouts where provider = 'razorpay' and provider_order_ref is not null and created_at > now() - interval '60 days'`,
  );
  for (const { id, order, amount, currency, receipt, at } of rows) {
    fake.orders.set(order, { id: order, amount: Number(amount), currency, receipt });
    if (id) {
      fake.payments.set(id, {
        id,
        orderRef: order,
        amount: Number(amount),
        currency,
        provider: 'razorpay',
        createdAt: Math.floor(at.getTime() / 1000),
      });
    }
  }
};
await rememberPayments();
/** Payments whose refund stays on its way, so that there is one to look at. */
const keepPending = new Set<string>();

const settleRefunds = async (): Promise<never> => {
  const seen = new Map<string, number>();
  for (;;) {
    await sleep(1_000);
    for (const { id, paymentId, status } of fake.refunds.values()) {
      if (status !== 'pending' || keepPending.has(paymentId)) {
        continue;
      }
      if (!seen.has(id)) {
        seen.set(id, Date.now());
      }
      if (Date.now() - seen.get(id)! < REFUND_MS) {
        continue;
      }
      await deliver(fake.razorpayRefundSettles(id)).catch((error: unknown) =>
        process.stderr.write(`Demo refund: ${String(error)}\n`),
      );
    }
  }
};
void settleRefunds();

/** Has the buyer pay an order, and returns the payment's id. */
const pay = async (orderId: string): Promise<string> => {
  await deliver(fake.razorpayPays(orderId));
  return [...fake.payments.values()].findLast(({ orderRef }) => orderRef === orderId)!.id;
};
await seed(db, fake, pay, keepPending);
await freshen(db, pay);
// Postgres does this by itself after a minute, but not when it is stopped sooner. Without it the organizer's figures take seconds.
await db.query('analyze');
const queued = {
  ...SHOWS.find((show) => show.queue)!,
  opensAt: new Date(Date.now() + QUEUE_OPENS_MS),
};
const queuedId = await eventNamed(queued.name);
process.stdout.write(`
The demo is ready. The landing page logs you in as either of them.
  Landing    ${WEB_URL}
  Buyer      ${ASHA.email}, ${PASSWORD}
  Organizer  ${MEERA.email}, ${PASSWORD}
  Store      ${WEB_URL}/${STORE.slug}
  Queue      ${WEB_URL}/${STORE.slug}/events/${queuedId} (opens at ${queued.opensAt.toLocaleTimeString()}, join before)
  Mail       ${MAIL_URL} (sign-in codes and tickets arrive here)

`);
void queue(queuedId).catch((error: unknown) =>
  process.stderr.write(`Demo queue: ${String(error)}\n`),
);
void fillIndia(db, pay).catch((error: unknown) =>
  process.stderr.write(`Demo events: ${String(error)}\n`),
);
await crowd(BUYERS, pay);

const deliver = async ({ body, headers }: WebhookDelivery): Promise<void> => {
  const answer = await fetch(`${API_URL}/v1/webhooks/razorpay`, { method: 'POST', body, headers });
  if (!answer.ok) {
    throw new Error(`The webhook was answered ${answer.status}`);
  }
};
