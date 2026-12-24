import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Redis } from 'ioredis';
import type { Discovery, Json } from '@kataar/shared';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { publishedEvent, smallTheatre, standingClub } from '@test/fixtures.js';
import { Client, createOrganizer, createTestApp, type Organizer, ownerQuery, type TestApp } from '@test/support.js';

type Found = Json<Discovery>;

/** Other test files share the database, so this file's shows are all in cities of its own. */
const PUNE = 'Pune-discover';
const KOCHI = 'Kochi-discover';
const GOA = 'Goa-discover';

const show = (by: Organizer, name: string, city: string, priceMinor: number, more: Record<string, unknown> = {}) =>
  publishedEvent(by.api, { ...standingClub(50), name: `${name} Hall`, city }, { name, maxTicketsPerHold: 50, ...more }, priceMinor);

describe('discovering events (e2e)', () => {
  let t: TestApp;
  let anyone: Client;
  let first: Organizer;
  let second: Organizer;

  const discover = async (query: Record<string, string>): Promise<Found> => {
    const res = await anyone.request('GET', `/v1/discover?${new URLSearchParams(query)}`);
    expect(res.statusCode).toBe(200);
    return res.json<Found>();
  };
  const names = async (query: Record<string, string>) => (await discover(query)).events.map(({ name }) => name);
  const house = async (name: string, quantity: number) => {
    const { event, venue } = await show(first, name, PUNE, 0, { startsAt: '2031-01-01T00:00:00.000Z' });
    const hold = await first.api('POST', `/v1/events/${event.id}/holds`, { seatIds: [], generalAdmission: [{ sectionId: venue.sections[0]?.id, quantity }] });
    expect(hold.statusCode).toBe(201);
    return hold.json<{ id: string }>().id;
  };
  const sell = async (id: string) => expect((await first.api('POST', `/v1/holds/${id}/confirm`, {})).statusCode).toBeLessThan(300);
  const words = async () => Object.fromEntries((await discover({ q: ' House', city: PUNE, from: '2030-12-31T00:00:00Z' })).events.map(({ name, left }) => [name, left]));

  beforeAll(async () => {
    t = await createTestApp();
    anyone = new Client(t.http);
    first = await createOrganizer(t, 'lantern');
    second = await createOrganizer(t, 'paperboat');
    await show(first, 'Raga Dawn', PUNE, 50_000, { category: 'music', startsAt: '2030-03-01T03:30:00.000Z' });
    await show(first, 'Open Lab', PUNE, 0, { category: 'workshop', startsAt: '2030-03-02T03:30:00.000Z' });
    await show(second, 'Loud 100% Night', PUNE.toLowerCase(), 90_000, { category: 'music', startsAt: '2030-03-03T03:30:00.000Z' });
    // Three that only their ids tell apart, and one of them with two prices
    const same = { startsAt: '2030-03-06T03:30:00.000Z' };
    await show(first, 'Twin One', GOA, 0, same);
    await show(second, 'Twin Two', GOA, 0, same);
    await publishedEvent(first.api, { ...smallTheatre, city: GOA }, { name: 'Twin Three', ...same }, 0);
    await show(second, 'Harbour Garba', KOCHI, 20_000, { type: 'garba', startsAt: '2030-03-04T03:30:00.000Z' });
  });

  afterAll(() => t.app.close());

  it('lists what every store has on sale, soonest first, with its store, place and lowest price', async () => {
    const { events, total } = await discover({ city: PUNE });

    expect(events.map(({ name }) => name)).toEqual(['Raga Dawn', 'Open Lab', 'Loud 100% Night']);
    expect(total).toBe(3);
    expect(events[0]).toEqual({
      id: expect.any(String),
      name: 'Raga Dawn',
      salesOpenAt: null,
      startsAt: '2030-03-01T03:30:00.000Z',
      endsAt: null,
      status: 'on_sale',
      category: 'music',
      type: null,
      venue: { name: 'Raga Dawn Hall', city: PUNE, timezone: 'Asia/Kolkata' },
      cheapest: { priceMinor: 50_000, currency: 'INR' },
      store: { name: 'lantern org', slug: expect.any(String) },
      left: 'many',
    });
  });

  it.each([
    ['part of its name, in any case', { q: 'raga d' }, ['Raga Dawn']],
    ['its venue', { q: 'open lab hall' }, ['Open Lab']],
    ['its organizer', { q: 'paperboat' }, ['Loud 100% Night']],
    ['signs that mean something to a database', { q: '100%' }, ['Loud 100% Night']],
    ['a wildcard, which is only a letter here', { q: '%a%' }, []],
    ['its category', { category: 'music' }, ['Raga Dawn', 'Loud 100% Night']],
    ['a price it stays under', { maxPriceMinor: '50000' }, ['Raga Dawn', 'Open Lab']],
    ['being free', { maxPriceMinor: '0' }, ['Open Lab']],
    ['its date, the end not included', { from: '2030-03-02T03:30:00Z', to: '2030-03-03T03:30:00Z' }, ['Open Lab']],
    ['several of these together', { category: 'music', maxPriceMinor: '60000' }, ['Raga Dawn']],
  ])('finds an event by %s', async (_by, query, expected) => {
    expect(await names({ city: PUNE, ...query })).toEqual(expected);
  });

  it.each([
    ['a character Postgres cannot store', { q: 'raga\0' }],
    ['a date that is no moment', { from: '2027-W05' }],
    ['the year 0', { to: '0000-01-01' }],
    ['the last day there is, which has no next one', { from: '9999-12-31T19:00:00Z' }],
    ['a price no database column holds', { maxPriceMinor: '1e300' }],
  ])('refuses %s with 400', async (_what, query) => {
    expect((await anyone.request('GET', `/v1/discover?${new URLSearchParams(query)}`)).statusCode).toBe(400);
  });

  it('finds events by the name of a city', async () => {
    expect(await names({ q: KOCHI.toUpperCase() })).toEqual(['Harbour Garba']);
  });

  it.each(['festival', 'dance'])('finds a type that stands in two categories under %s', async (category) => {
    const { events } = await discover({ category, city: KOCHI });
    expect(events).toMatchObject([{ name: 'Harbour Garba', type: 'garba', category: 'festival' }]);
  });

  it('names each city once, whatever is asked for', async () => {
    const { cities } = await discover({ q: 'nothing is called this' });
    expect(cities.filter((city) => city.toLowerCase().endsWith('-discover')).map((city) => city.toLowerCase())).toEqual([GOA, KOCHI, PUNE].map((city) => city.toLowerCase()));
  });

  it.each([
    ['soonest', ['Raga Dawn', 'Open Lab', 'Loud 100% Night']],
    ['price', ['Open Lab', 'Raga Dawn', 'Loud 100% Night']],
  ])('goes through all pages by %s without missing or repeating one', async (sort, expected) => {
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: Found = await discover({ city: PUNE, sort, limit: '1', ...(cursor && { cursor }) });
      expect(page.total).toBe(3);
      seen.push(...page.events.map(({ name }) => name));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toEqual(expected);
  });

  it.each(['soonest', 'price'])('pages by %s through events that start together and cost the same', async (sort) => {
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: Found = await discover({ city: GOA, sort, limit: '1', ...(cursor && { cursor }) });
      seen.push(...page.events.map(({ name }) => name));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen.toSorted()).toEqual(['Twin One', 'Twin Three', 'Twin Two']);
  });

  it('takes the lowest of several prices', async () => {
    const { events } = await discover({ city: GOA, maxPriceMinor: '0' });
    expect(events.find(({ name }) => name === 'Twin Three')?.cheapest).toEqual({ priceMinor: 0, currency: 'INR' });
  });

  it('counts the places of every store, once for everyone who asks at the same time, and not for long', async () => {
    const place = 'Diu-discover';
    const { event, venue } = await show(second, 'Full Boat', place, 0);
    await show(first, 'Empty Boat', place, 0);
    expect((await second.api('POST', `/v1/events/${event.id}/holds`, { seatIds: [], generalAdmission: [{ sectionId: venue.sections[0]?.id, quantity: 50 }] })).statusCode).toBe(201);

    const counts = vi.spyOn(t.app.get(TenantDb), 'withTenant');
    const answers = await Promise.all(Array.from({ length: 30 }, () => discover({ city: place })));
    const counted = counts.mock.calls.length;
    counts.mockRestore();

    for (const { events } of answers) expect(Object.fromEntries(events.map(({ name, left }) => [name, left]))).toEqual({ 'Full Boat': 'none', 'Empty Boat': 'many' });
    // Once per store, and again only for whoever looked just before the first count was written down
    expect(counted).toBeLessThan(10);
    const ttl = await t.app.get<Redis>(VALKEY).ttl(`discover:left:${event.id}`);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(30);
  });

  it('finds what runs in a period, and not what ended in its first night', async () => {
    const place = 'Gokarna-discover';
    // Friday to Sunday, and Friday's party until 2 am on Saturday, in India
    await show(first, 'Three Days', place, 0, { startsAt: '2030-05-03T06:30:00Z', endsAt: '2030-05-05T15:30:00Z', salesEndAt: '2030-05-05T15:30:00Z' });
    await show(first, 'One Night', place, 0, { startsAt: '2030-05-03T16:30:00Z', endsAt: '2030-05-03T20:30:00Z' });
    const on = (day: number) => names({ city: place, from: `2030-05-0${day}T00:00:00+05:30`, to: `2030-05-0${day + 1}T00:00:00+05:30` });

    expect(await on(2)).toEqual([]);
    expect(await on(3)).toEqual(['Three Days', 'One Night']);
    expect(await on(4)).toEqual(['Three Days']);
    expect(await on(5)).toEqual(['Three Days']);
    expect(await on(6)).toEqual([]);
  });

  it('puts what runs already after the events of the first day', async () => {
    const place = 'Hampi-discover';
    await show(first, 'Six Weeks', place, 0, { startsAt: '2030-06-01T06:30:00Z', endsAt: '2030-07-14T12:30:00Z', salesEndAt: '2030-07-14T12:30:00Z' });
    await show(first, 'Saturday Evening', place, 0, { startsAt: '2030-06-08T14:30:00Z' });
    await show(first, 'Sunday Morning', place, 0, { startsAt: '2030-06-09T04:30:00Z' });
    const ordered = ['Saturday Evening', 'Six Weeks', 'Sunday Morning'];
    const weekend = { city: place, from: '2030-06-08T00:00:00+05:30', to: '2030-06-10T00:00:00+05:30' };
    expect(await names(weekend)).toEqual(ordered);

    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: Found = await discover({ ...weekend, limit: '1', ...(cursor && { cursor }) });
      seen.push(...page.events.map(({ name }) => name));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toEqual(ordered);
  });

  it('leaves out an event whose sale is closed', async () => {
    const place = 'Leh-discover';
    const { event } = await show(first, 'Closed Door', place, 0);
    await ownerQuery("update events set status = 'closed' where id = $1", [event.id]);
    const { events, total, cities } = await discover({ city: place });
    expect({ events, total, listed: cities.includes(place) }).toEqual({ events: [], total: 0, listed: false });
  });

  it('says in a word when few places are left and when none are, and forgets holds that ran out', async () => {
    // 50 places each, and one order takes up to 50
    await sell(await house('Sold House', 50));
    await house('Waiting House', 50);
    await sell(await house('Tight House', 45));
    await sell(await house('Roomy House', 44));

    expect(await words()).toEqual({ 'Sold House': 'none', 'Waiting House': 'none', 'Tight House': 'few', 'Roomy House': 'many' });

    t.clock.advance(3_600);
    const valkey = t.app.get<Redis>(VALKEY);
    await valkey.del(await valkey.keys('discover:left:*'));
    expect(await words()).toMatchObject({ 'Sold House': 'none', 'Waiting House': 'many' });
  });

  it('goes on without its memory: a list, and every page of a store, does not need Valkey', async () => {
    const place = 'Daman-discover';
    await show(first, 'Forgotten Boat', place, 0);
    const valkey = t.app.get<Redis>(VALKEY);
    const spies = [vi.spyOn(valkey, 'mget'), vi.spyOn(valkey, 'set')].map((command) => command.mockRejectedValue(new Error('Connection is closed.')));
    try {
      expect((await discover({ city: place })).events).toMatchObject([{ name: 'Forgotten Boat', left: 'many' }]);
      expect((await anyone.request('GET', `/v1/store/${first.slug}`)).statusCode).toBe(200);
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
  });

  it('never shows a draft, or an event that nobody can buy any more', async () => {
    const venue = (await first.api('POST', '/v1/venues', { ...standingClub(5), city: KOCHI })).json<{ id: string; sections: { id: string }[] }>();
    const draft = await first.api('POST', '/v1/events', {
      venueId: venue.id,
      name: 'Secret Draft',
      startsAt: '2030-03-05T03:30:00.000Z',
      ticketTypes: [{ name: 'Floor', priceMinor: 0, currency: 'INR', sectionIds: [venue.sections[0]?.id] }],
    });
    expect(draft.statusCode).toBe(201);
    await show(first, 'Already Begun', KOCHI, 0, { startsAt: new Date(t.clock.now().getTime() + 60_000).toISOString() });
    const inMinutes = (minutes: number) => new Date(t.clock.now().getTime() + minutes * 60_000).toISOString();
    await show(first, 'Sales Ended', KOCHI, 0, { startsAt: inMinutes(60), salesEndAt: inMinutes(1) });
    await show(first, 'Still Selling', KOCHI, 0, { startsAt: inMinutes(1), endsAt: inMinutes(60), salesEndAt: inMinutes(60) });
    t.clock.advance(120);

    expect(await names({ city: KOCHI })).toEqual(['Still Selling', 'Harbour Garba']);
  });

  it.each([
    ['category', 'circus'],
    ['from', 'yesterday'],
    ['maxPriceMinor', '-1'],
    ['limit', '1000'],
    ['cursor', 'last'],
    ['colour', 'red'],
  ])('refuses a %s of "%s"', async (name, value) => {
    expect((await anyone.request('GET', `/v1/discover?${name}=${value}`)).statusCode).toBe(400);
  });
});
