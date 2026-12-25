// How many open seat maps an API process serves, and how long a taken seat needs to reach all of them.
// Run with Node, not k6: it holds tens of thousands of idle connections, which k6 needs far more memory for.
//   VIEWERS=15000 API_URLS=http://127.0.0.1:4100 node load/viewers.mjs
// One client address can open about 16,000 connections to one port, so give each API process its own port in API_URLS.
import { connect } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

const API_URLS = (process.env.API_URLS ?? 'http://127.0.0.1:4100').split(',');
const API = API_URLS[0];
const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:8030';
const ORIGIN = process.env.WEB_URL ?? 'http://localhost:3100';
const VIEWERS = Number(process.env.VIEWERS ?? 10_000);
const ROUNDS = Number(process.env.ROUNDS ?? 10);
const OPENING_AT_ONCE = 100; // macOS refuses connections beyond a queue of 128

const call = async (method, path, { body, headers = {} } = {}) => {
  const res = await fetch(path.startsWith('http') ? path : API + path, {
    method,
    redirect: 'manual',
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body && JSON.stringify(body),
  });
  if (res.status >= 400) {
    throw new Error(`${method} ${path} answered ${res.status}: ${await res.text()}`);
  }
  return res;
};

/** The API answers before the mail is sent, so this looks a few times. */
const mailedCode = async (email) => {
  for (let attempt = 0; attempt < 20; attempt++) {
    const { messages } = await (
      await call('GET', `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)
    ).json();
    if (messages[0]) {
      return (
        await (await call('GET', `${MAILPIT}/api/v1/message/${messages[0].ID}`)).json()
      ).Text.match(/\b\d{8}\b/)[0];
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('No sign-in code arrived');
};

/** A new organizer with a 50,000-seat stadium on sale. */
const stadiumOnSale = async () => {
  const email = `viewers-${Date.now()}@example.test`;
  const slug = `viewers-${Date.now()}`;
  const browser = { origin: ORIGIN };
  await call('POST', '/v1/auth/email-otp/send-verification-otp', {
    body: { email, type: 'sign-in' },
    headers: browser,
  });
  const signedIn = await call('POST', '/v1/auth/sign-in/email-otp', {
    body: { email, otp: await mailedCode(email) },
    headers: browser,
  });
  const cookie = signedIn.headers
    .getSetCookie()
    .map((line) => line.split(';')[0])
    .join('; ');
  await call('POST', '/v1/auth/organization/create', {
    body: { name: 'Viewers', slug },
    headers: { ...browser, cookie },
  });
  // Creating the organization makes it the session's active one.
  const { key } = await (
    await call('POST', '/v1/api-keys', {
      body: { name: 'viewers' },
      headers: { ...browser, cookie },
    })
  ).json();
  const auth = { authorization: `Bearer ${key}` };
  const rows = Array.from({ length: 50 }, (_, row) => ({ label: `R${row + 1}`, seats: 50 }));
  const sections = Array.from({ length: 20 }, (_, block) => ({
    name: `Block ${block + 1}`,
    kind: 'reserved',
    rows,
  }));
  const venue = await (
    await call('POST', '/v1/venues', {
      body: { name: 'Stadium', timezone: 'Asia/Kolkata', sections },
      headers: auth,
    })
  ).json();
  const sectionIds = venue.sections.map((section) => section.id);
  const ticketTypes = [{ name: 'Seat', priceMinor: 100_000, currency: 'INR', sectionIds }];
  const event = await (
    await call('POST', '/v1/events', {
      body: {
        venueId: venue.id,
        name: 'Viewer load',
        startsAt: '2030-01-15T14:30:00.000Z',
        ticketTypes,
      },
      headers: auth,
    })
  ).json();
  await call('POST', `/v1/events/${event.id}/publish`, { headers: auth });
  const path = `/v1/store/${slug}/events/${event.id}`;
  const { seatIds } = await (await call('GET', `${path}/sections/${sectionIds[0]}/seats`)).json();
  return { eventId: event.id, path, auth, seatIds };
};

const sale = await stadiumOnSale();
let round = null;
let connected = 0;
let lost = 0;
let retried = 0;

const openViewer = (url) => {
  const { hostname, port } = new URL(url);
  return new Promise((resolve, reject) => {
    const socket = connect(Number(port), hostname);
    let ready = false;
    socket.on('connect', () =>
      socket.write(`GET ${sale.path}/live HTTP/1.1\r\nHost: ${hostname}\r\n\r\n`),
    );
    socket.on('data', (chunk) => {
      if (chunk.includes('event: delta')) {
        round?.latencies.push(performance.now() - round.startedAt);
      }
      if (!ready && chunk.includes('event: snapshot')) {
        ready = true;
        connected++;
        resolve();
      }
    });
    socket.on('close', () => (ready ? lost++ : reject(new Error('Closed before the snapshot'))));
    socket.on('error', (error) => (ready ? undefined : reject(error)));
  });
};

const openedAt = performance.now();
let next = 0;
await Promise.all(
  Array.from({ length: OPENING_AT_ONCE }, async () => {
    while (next < VIEWERS) {
      const url = API_URLS[next++ % API_URLS.length];
      // One more try, as a browser would.
      await openViewer(url).catch(async () => {
        retried++;
        await sleep(500);
        await openViewer(url);
      });
    }
  }),
);
process.stdout.write(
  `${connected} viewers connected in ${((performance.now() - openedAt) / 1000).toFixed(1)} s, ${retried} after a retry\n`,
);

const all = [];
let missed = 0;
for (let i = 0; i < ROUNDS; i++) {
  await sleep(1_000 + Math.random() * 500); // not in step with the server's ticks
  round = { startedAt: performance.now(), latencies: [] };
  await call('POST', `/v1/events/${sale.eventId}/holds`, {
    body: { seatIds: [sale.seatIds[i]] },
    headers: sale.auth,
  });
  await sleep(2_000);
  missed += VIEWERS - round.latencies.length;
  all.push(...round.latencies);
}
all.sort((a, b) => a - b);
const at = (share) => Math.round(all[Math.min(all.length - 1, Math.floor(all.length * share))]);
process.stdout.write(
  `hold sent to change seen: p50 ${at(0.5)} ms, p99 ${at(0.99)} ms, max ${at(1)} ms; missed ${missed}, lost connections ${lost}\n`,
);
process.exit(missed === 0 && lost === 0 && at(1) < 1_000 ? 0 : 1);
