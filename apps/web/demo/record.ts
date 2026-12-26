// Saves what the pages ask, for the demo that runs without a server (packages/demo). Needs `pnpm demo` running, with all its events.
import { existsSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  DISCOVER_SORT,
  type DiscoveredEvent,
  type Discovery,
  type EventDetails,
  indiaDay,
  type Json,
  type LiveMessages,
  type MyTickets,
  type OrderList,
  SECTION_KIND,
  type SeriesDates,
  type ShowNames,
  startOfIndiaDay,
  type StoreHome,
} from '@kataar/shared';
import { PASSWORD, Person } from './client.ts';
import { ASHA, MEERA } from './seed.ts';

const ROOT = new URL('../../../', import.meta.url);
const DATA = new URL('packages/demo/src/data/', ROOT);
/** The API takes 1,200 requests a minute from one address. */
const PAUSE_MS = 55;
const PAGE = 48;
/** All that the demo has ever sold. */
const DAYS_OF_REPORT = 90;

for (const file of ['.env', '.env.example']) {
  if (existsSync(new URL(file, ROOT))) {
    process.loadEnvFile(new URL(file, ROOT));
  }
}
const { API_URL = '' } = process.env;

const recordedAt = new Date().toISOString();

type Answers = Record<string, unknown>;
type Card = Json<DiscoveredEvent>;

const stranger = new Person('', '');
const ask = async <T>(person: Person, path: string): Promise<T> => {
  await sleep(PAUSE_MS);
  return person.call<T>(path);
};

const LEFT_OUT: Record<string, unknown> = { video: null, greetings: [] };
/** Pictures and videos stay behind: without one the website draws a poster itself. */
const withoutMedia = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(withoutMedia);
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if ('sizes' in value || 'mp4Url' in value) {
    return null;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [
      key,
      key in LEFT_OUT ? LEFT_OUT[key] : withoutMedia(inner),
    ]),
  );
};

const save = (file: string, value: object): void => {
  // One line for each entry, so that a new recording can be compared with the one before
  const lines = Object.entries(withoutMedia(value) as object).map(
    ([key, inner]) => `${JSON.stringify(key)}:${JSON.stringify(inner)}`,
  );
  const text = `{\n${lines.join(',\n')}\n}\n`;
  const leak = /localhost|127\.0\.0\.1|"token"|@(?![\w.-]+\.test\b)[\w-]+\.\w+/.exec(text);
  if (leak) {
    throw new Error(`${file} would hold ${text.slice(leak.index - 60, leak.index + 60)}`);
  }
  writeFileSync(new URL(file, DATA), text);
  process.stdout.write(`${file}: ${Math.round(text.length / 1024)} kB\n`);
};

const listAll = async (query: string): Promise<Card[]> => {
  const events: Card[] = [];
  let cursor: string | null = null;
  do {
    const page: Json<Discovery> = await ask(
      stranger,
      `/v1/discover?limit=${PAGE}&${query}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    );
    events.push(...page.events);
    cursor = page.nextCursor;
  } while (cursor);
  return events;
};

/** The first message on the line that tells which seats are free. */
const readSnapshot = async (path: string): Promise<LiveMessages['snapshot']> => {
  await sleep(PAUSE_MS);
  const line = new AbortController();
  const answer = await fetch(`${API_URL}${path}/live`, { signal: line.signal });
  if (answer.status === 503) {
    // Nobody has looked at this event yet, so the API is still counting
    return readSnapshot(path);
  }
  let text = '';
  for await (const part of answer.body!.pipeThrough(new TextDecoderStream())) {
    text += part;
    const found = /event: ?snapshot\ndata: ?(.+)\n/.exec(text)?.[1];
    if (found) {
      line.abort();
      return JSON.parse(found) as LiveMessages['snapshot'];
    }
  }
  throw new Error(`No snapshot from ${path}: ${answer.status}`);
};

const recordEvent = async (slug: string, id: string) => {
  const path = `/v1/store/${slug}/events/${id}`;
  const details = await ask<Json<EventDetails>>(stranger, path);
  const hasSeats = details.sections.some(({ kind }) => kind === SECTION_KIND.RESERVED);
  return {
    details,
    seatMap: hasSeats ? await ask<object>(stranger, `${path}/seatmap`) : null,
    free: await readSnapshot(path),
  };
};

const recordStores = async (cards: Card[], tickets: MyTickets['tickets']) => {
  const slugs = [...new Set([...cards, ...tickets].map(({ store }) => store.slug))];
  const stores: Answers = {};
  const onSale = new Map(cards.map((card) => [card.id, card]));
  const events: Record<string, Awaited<ReturnType<typeof recordEvent>> & { card: Card | null }> =
    {};
  const addEvent = async (slug: string, id: string, card: Card | null) => {
    events[id] ??= { card: onSale.get(id) ?? card, ...(await recordEvent(slug, id)) };
  };
  for (const slug of slugs) {
    const { name, events: shown } = await ask<Json<StoreHome>>(stranger, `/v1/store/${slug}`);
    stores[slug] = { name, events: shown.map(({ id }) => id) };
    for (const card of shown) {
      await addEvent(slug, card.id, { ...card, store: { name, slug } });
    }
  }
  for (const { id, store } of cards) {
    await addEvent(store.slug, id, null);
  }
  for (const { event, store } of tickets) {
    await addEvent(store.slug, event.id, null);
  }
  const series: Answers = {};
  for (const { details, card } of Object.values(events)) {
    if (details.seriesId && card && !series[details.seriesId]) {
      const path = `/v1/store/${card.store.slug}/series/${details.seriesId}`;
      const dates = await ask<Json<SeriesDates>>(stranger, path);
      series[details.seriesId] = dates;
      for (const { id } of [...dates.dates, ...dates.passes]) {
        await addEvent(card.store.slug, id, null);
      }
    }
  }
  return { stores, events, series };
};

const recordBuyer = async (asha: Person): Promise<Answers> => ({
  '/v1/account': await ask(asha, '/v1/account'),
  '/v1/account/tickets': await ask(asha, '/v1/account/tickets'),
  '/v1/account/wishes': await ask(asha, '/v1/account/wishes'),
});

const OF_ORGANIZER = [
  '/v1/account',
  '/v1/events/names',
  '/v1/events?group=series&when=upcoming',
  '/v1/events?group=series&when=draft',
  '/v1/events?group=series&when=over',
  '/v1/events?when=upcoming',
  '/v1/events?when=draft',
  '/v1/events?when=over',
  '/v1/money',
  '/v1/payouts',
  '/v1/organizer-profile',
  '/v1/team',
  '/v1/venues',
  '/v1/audit-events',
  '/v1/reports/till',
  '/v1/api-keys',
  '/v1/webhooks',
];
const OF_EVENT = ['', '/sales', '/explore', '/fairness', '/cancellation', '/dates'];

const recordOrganizer = async (meera: Person): Promise<Answers> => {
  const answers: Answers = {};
  const keep = async (path: string) => {
    answers[path] = await ask(meera, path);
  };
  for (const path of OF_ORGANIZER) {
    await keep(path);
  }
  const to = indiaDay(recordedAt);
  const from = indiaDay(startOfIndiaDay(to, -DAYS_OF_REPORT));
  answers['/v1/reports/sales'] = await ask(meera, `/v1/reports/sales?from=${from}&to=${to}`);
  const { shows } = answers['/v1/events/names'] as Json<ShowNames>;
  for (const { id } of shows) {
    for (const part of OF_EVENT) {
      await keep(`/v1/events/${id}${part}`);
    }
  }
  for (const { id } of (answers['/v1/venues'] as { venues: { id: string }[] }).venues) {
    await keep(`/v1/venues/${id}`);
  }
  const { orders } = await ask<Json<OrderList>>(meera, '/v1/orders?limit=100');
  const refused = await ask<Json<OrderList>>(meera, '/v1/orders?refundRefused=true&limit=20');
  const all = [
    ...new Map([...orders, ...refused.orders].map((order) => [order.id, order])).values(),
  ];
  answers['/v1/orders'] = { orders: all, nextCursor: null };
  for (const { id } of all) {
    await keep(`/v1/orders/${id}`);
  }
  return answers;
};

const signIn = async ({ name, email }: Person): Promise<Person> => {
  const person = new Person(name, email);
  await person.call('/v1/auth/sign-in/email', { email, password: PASSWORD });
  return person;
};

const buyer = await recordBuyer(await signIn(ASHA));
save('buyer.json', buyer);
save('organizer.json', await recordOrganizer(await signIn(MEERA)));
const cards = await listAll(`sort=${DISCOVER_SORT.SOONEST}`);
const { stores, events, series } = await recordStores(
  cards,
  (buyer['/v1/account/tickets'] as MyTickets).tickets,
);
save('events.json', events);
save('places.json', {
  recordedAt,
  explore: cards.map(({ id }) => id),
  newest: (await listAll(`sort=${DISCOVER_SORT.NEW}`)).map(({ id }) => id),
  picked: (await listAll('picked=true')).map(({ id }) => id),
  stores,
  series,
});
