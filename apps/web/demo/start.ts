// `pnpm demo`: everything `pnpm dev` starts, plus a store full of shows and a test payment window, so the whole way
// from browsing to a ticket can be clicked through without provider keys. Data stays in the local database.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { FAKE_RAZORPAY, FakePaymentProviders } from '../../api/test/fakes/payment-providers.ts';
import { type DemoShow, SHOWS } from './shows.ts';

const ROOT = new URL('../../../', import.meta.url);
const PAYMENTS_PORT = 4620;
const STORE = { name: 'Rang Bhavan Presents', slug: 'rang-bhavan' };

// The first file to set a variable wins, so .env.example only fills the gaps
for (const file of ['.env', '.env.example']) if (existsSync(new URL(file, ROOT))) process.loadEnvFile(new URL(file, ROOT));
const { API_URL = '', WEB_URL = '' } = process.env;
const MAIL_URL = 'http://localhost:8030';

const fake = await FakePaymentProviders.start();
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
    NEXT_PUBLIC_DEMO_STORE: STORE.slug,
    NEXT_PUBLIC_RAZORPAY_SCRIPT_URL: `http://localhost:${PAYMENTS_PORT}/checkout.js`,
  },
});
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => dev.kill('SIGTERM'));
dev.once('exit', (code) => process.exit(code ?? 0));

await until(async () => (await fetch(`${API_URL}/readyz`)).ok);
if (!(await fetch(`${API_URL}/v1/store/${STORE.slug}`)).ok) await fillStore();
process.stdout.write(`\nThe demo is ready.\n  Store   ${WEB_URL}/${STORE.slug}\n  Mail    ${MAIL_URL} (sign-in codes and tickets arrive here)\n\n`);

/** Serves the window's script, and pays orders by delivering the provider's signed webhook. */
async function startPaymentWindow(): Promise<void> {
  const script = readFileSync(new URL('payment-window.js', import.meta.url));
  const server = createServer((request, response) => {
    const orderId = /^\/pay\/(\w+)$/.exec(request.url ?? '')?.[1];
    response.setHeader('access-control-allow-origin', WEB_URL);
    if (request.url === '/checkout.js') return void response.setHeader('content-type', 'text/javascript').end(script);
    if (request.method !== 'POST' || !orderId) return void response.writeHead(404).end();
    pay(orderId).then(
      () => response.end(),
      () => response.writeHead(502).end(),
    );
  });
  await new Promise<void>((resolve) => server.listen(PAYMENTS_PORT, 'localhost', resolve));
}

async function pay(orderId: string): Promise<void> {
  const { body, headers } = fake.razorpayPays(orderId);
  const answer = await fetch(`${API_URL}/v1/webhooks/razorpay`, { method: 'POST', body, headers });
  if (!answer.ok) throw new Error(`The webhook was answered ${answer.status}`);
}

async function until(works: () => Promise<boolean>): Promise<void> {
  while (!(await works().catch(() => false))) await sleep(500);
}

async function fillStore(): Promise<void> {
  let cookie = '';
  const call = async <T>(path: string, data?: object): Promise<T> => {
    const response = await fetch(`${API_URL}${path}`, {
      method: data ? 'POST' : 'GET',
      headers: { origin: WEB_URL, cookie, ...(data && { 'content-type': 'application/json' }) },
      ...(data && { body: JSON.stringify(data) }),
      redirect: 'manual',
    });
    if (response.status >= 400) throw new Error(`${path} answered ${response.status}: ${await response.text()}`);
    const set = response.headers.getSetCookie().map((value) => value.split(';')[0]);
    if (set.length > 0) cookie = set.join('; ');
    return (await response.json().catch(() => null)) as T;
  };

  const email = `demo-${Date.now()}@example.test`;
  await call('/v1/auth/sign-up/email', { email, password: crypto.randomUUID(), name: 'Demo organizer' });
  let link: string | undefined;
  await until(async () => {
    const { messages } = (await (await fetch(`${MAIL_URL}/api/v1/search?query=to:${email}`)).json()) as { messages: { ID: string }[] };
    const { Text } = (await (await fetch(`${MAIL_URL}/api/v1/message/${messages[0]?.ID}`)).json()) as { Text: string };
    link = Text.match(/https?:\/\/\S+/)?.[0];
    return link !== undefined;
  });
  const { pathname, search } = new URL(link!);
  await call(pathname + search);
  await call('/v1/auth/organization/create', STORE);
  for (const show of SHOWS) await putOnSale(show, call);
}

async function putOnSale({ name, venueName, startsAt, venue, groupsSold }: DemoShow, call: <T>(path: string, data?: object) => Promise<T>): Promise<void> {
  const { sections } = venue;
  const created = await call<{ id: string; sections: { id: string }[] }>('/v1/venues', {
    name: venueName,
    timezone: 'Asia/Kolkata',
    stage: venue.stage,
    sections: sections.map(({ priceMinor: _price, ...section }) => section),
  });
  const byPrice = Map.groupBy(sections.entries(), ([, { priceMinor }]) => priceMinor);
  const event = await call<{ id: string }>('/v1/events', {
    venueId: created.id,
    name,
    startsAt,
    ticketTypes: [...byPrice].map(([priceMinor, group]) => ({
      name: group[0]![1].name.split(' ')[0],
      priceMinor,
      currency: 'INR',
      sectionIds: group.map(([i]) => created.sections[i]!.id),
    })),
  });
  await call(`/v1/events/${event.id}/publish`, {});

  // Groups of eight next to each other, spread over the house
  for (let group = 0; group < groupsSold; group++) {
    const section = created.sections[(group * 7) % created.sections.length]!;
    const { seatIds } = await call<{ seatIds: string[] }>(`/v1/store/${STORE.slug}/events/${event.id}/sections/${section.id}/seats`);
    const from = (group * 53) % (seatIds.length - 8);
    const hold = await call<{ id: string }>(`/v1/events/${event.id}/holds`, { seatIds: seatIds.slice(from, from + 8), generalAdmission: [] }).catch(() => null);
    if (!hold) continue; // overlaps an earlier group
    if (sections[0]!.priceMinor === 0) continue; // a free hold simply runs out
    const { clientParams } = await call<{ clientParams: { orderId: string } }>(`/v1/holds/${hold.id}/checkout`, { provider: 'razorpay' });
    await pay(clientParams.orderId);
  }
}
