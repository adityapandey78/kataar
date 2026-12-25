import type { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Discovery, Json, OnSaleOverview, Suggestions } from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { publishedEvent, smallTheatre, standingClub } from '@test/fixtures.js';
import {
  approve,
  Client,
  createOrganizer,
  createTestApp,
  type Organizer,
  ownerQuery,
  type TestApp,
} from '@test/support.js';

type Found = Json<Discovery>;

/** Other test files share the database, so this file's shows are all in cities of its own. */
const PUNE = 'Pune-discover';
const KOCHI = 'Kochi-discover';
const GOA = 'Goa-discover';

/** Without these an outing does not stand under Outdoors. */
const READY = { level: 'easy', weather: 'goes_ahead' };

const show = (
  by: Organizer,
  name: string,
  city: string,
  priceMinor: number,
  more: Record<string, unknown> = {},
) =>
  publishedEvent(
    by.api,
    { ...standingClub(50), name: `${name} Hall`, city },
    { name, maxTicketsPerHold: 50, ...more },
    priceMinor,
  );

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
  const names = async (query: Record<string, string>) =>
    (await discover(query)).events.map(({ name }) => name);
  /** Every page after the other. `between` happens before each but the first. */
  const allPages = async (query: Record<string, string>, between?: () => Promise<unknown>) => {
    const pages: Found[] = [await discover({ ...query, limit: '1' })];
    for (let cursor = pages[0]!.nextCursor; cursor; cursor = pages.at(-1)!.nextCursor) {
      await between?.();
      pages.push(await discover({ ...query, limit: '1', cursor }));
    }
    return pages.flatMap(({ events }) => events.map(({ name }) => name));
  };
  const house = async (name: string, quantity: number) => {
    const { event, venue } = await show(first, name, PUNE, 0, {
      startsAt: '2031-01-01T00:00:00.000Z',
    });
    const hold = await first.api('POST', `/v1/events/${event.id}/holds`, {
      seatIds: [],
      generalAdmission: [{ sectionId: venue.sections[0]?.id, quantity }],
    });
    expect(hold.statusCode).toBe(201);
    return hold.json<{ id: string }>().id;
  };
  const sell = async (id: string) =>
    expect((await first.api('POST', `/v1/holds/${id}/confirm`, {})).statusCode).toBeLessThan(300);
  const words = async () =>
    Object.fromEntries(
      (await discover({ q: ' House', city: PUNE, from: '2030-12-31T00:00:00Z' })).events.map(
        ({ name, left }) => [name, left],
      ),
    );

  beforeAll(async () => {
    t = await createTestApp();
    anyone = new Client(t.http);
    first = await createOrganizer(t, 'lantern');
    second = await createOrganizer(t, 'paperboat');
    await approve(first, second);
    await show(first, 'Raga Dawn', PUNE, 50_000, {
      category: 'music',
      startsAt: '2030-03-01T03:30:00.000Z',
    });
    await show(first, 'Open Lab', PUNE, 0, {
      category: 'workshop',
      startsAt: '2030-03-02T03:30:00.000Z',
    });
    await show(second, 'Loud 100% Night', PUNE.toLowerCase(), 90_000, {
      category: 'music',
      startsAt: '2030-03-03T03:30:00.000Z',
    });
    // Three that only their ids tell apart, and one of them with two prices
    const same = { startsAt: '2030-03-06T03:30:00.000Z' };
    await show(first, 'Twin One', GOA, 0, same);
    await show(second, 'Twin Two', GOA, 0, same);
    await publishedEvent(
      first.api,
      { ...smallTheatre, city: GOA },
      { name: 'Twin Three', ...same },
      0,
    );
    await show(second, 'Harbour Garba', KOCHI, 20_000, {
      type: 'garba',
      startsAt: '2030-03-04T03:30:00.000Z',
    });
  });

  afterAll(() => t.app.close());

  it('lists what every store has on sale, soonest first, with its store, place and lowest price', async () => {
    const { events, counts } = await discover({ city: PUNE });

    expect(events.map(({ name }) => name)).toEqual(['Raga Dawn', 'Open Lab', 'Loud 100% Night']);
    expect(counts?.total).toBe(3);
    expect(events[0]).toEqual({
      id: expect.any(String),
      name: 'Raga Dawn',
      poster: null,
      salesOpenAt: null,
      nextTicketsAt: null,
      startsAt: '2030-03-01T03:30:00.000Z',
      endsAt: null,
      status: 'on_sale',
      category: 'music',
      type: null,
      level: null,
      minAge: null,
      venue: { name: 'Raga Dawn Hall', city: PUNE, timezone: 'Asia/Kolkata' },
      cheapest: { priceMinor: 51_770, currency: 'INR' },
      store: { name: 'lantern org', slug: expect.any(String) },
      left: 'many',
      series: null,
    });
  });

  it.each([
    ['the beginning of words in its name, in any case', { q: 'raga d' }, ['Raga Dawn']],
    ['its words in any order, each in a name of its own', { q: 'lantern dawn' }, ['Raga Dawn']],
    ['every word, so one that is nowhere finds nothing', { q: 'raga elephant' }, []],
    ['words and not letters: "art" is in no "party"', { q: 'aga' }, []],
    ['its category in a word', { q: 'concerts' }, ['Raga Dawn', 'Loud 100% Night']],
    ['its venue', { q: 'open lab hall' }, ['Open Lab']],
    ['its organizer', { q: 'paperboat' }, ['Loud 100% Night']],
    ['signs that mean something to a database', { q: '100%' }, ['Loud 100% Night']],
    ['a pattern, which is only letters here', { q: '.*a|b' }, []],
    ['signs alone', { q: '%' }, []],
    ['its category', { category: 'music' }, ['Raga Dawn', 'Loud 100% Night']],
    [
      'a price it stays under, booking fee included',
      { maxPriceMinor: '51770' },
      ['Raga Dawn', 'Open Lab'],
    ],
    ['a price only the booking fee goes over', { maxPriceMinor: '51769' }, ['Open Lab']],
    ['being free', { maxPriceMinor: '0' }, ['Open Lab']],
    [
      'its date, the end not included',
      { from: '2030-03-02T03:30:00Z', to: '2030-03-03T03:30:00Z' },
      ['Open Lab'],
    ],
    ['several of these together', { category: 'music', maxPriceMinor: '60000' }, ['Raga Dawn']],
  ])('finds an event by %s', async (_by, query, expected) => {
    expect(await names({ city: PUNE, ...query })).toEqual(expected);
  });

  it.each([
    ['a character Postgres cannot store', { q: 'raga\0' }],
    ['a date that is no moment', { from: '2027-W05' }],
    ['the year 0', { to: '0000-01-01' }],
    ['the last day there is, which has no next one', { from: '9999-12-31T19:00:00Z' }],
    ['a language we do not know', { language: 'xx' }],
    ['no event of a day at all', { perDay: '0' }],
    ['a price no database column holds', { maxPriceMinor: '1e300' }],
  ])('refuses %s with 400', async (_what, query) => {
    expect(
      (await anyone.request('GET', `/v1/discover?${new URLSearchParams(query)}`)).statusCode,
    ).toBe(400);
  });

  it('finds events by the name of a city, and by a word for what they are', async () => {
    expect(await names({ q: KOCHI.toUpperCase() })).toEqual(['Harbour Garba']);
    expect(await names({ q: 'dandiya', city: KOCHI })).toEqual(['Harbour Garba']);
    expect(await names({ q: 'yoga', city: KOCHI })).toEqual([]);
  });

  it('finds a name with an apostrophe, typed with one or without', async () => {
    const place = 'Panna-discover';
    await show(first, 'Don’t Tell', place, 0);
    for (const q of ["don't tell", 'don’t', 'dont']) {
      expect(await names({ city: place, q })).toEqual(['Don’t Tell']);
    }
  });

  it('turns the page behind an event in the last years there are', async () => {
    const place = 'Mhow-discover';
    await show(first, 'Far Off', place, 0, { startsAt: '9998-01-01T00:00:00.000Z' });
    await show(first, 'Further Off', place, 0, { startsAt: '9998-01-02T00:00:00.000Z' });
    for (const sort of ['soonest', 'price', 'new']) {
      expect((await allPages({ city: place, sort })).toSorted()).toEqual([
        'Far Off',
        'Further Off',
      ]);
    }
  });

  it('takes a city with its suburbs and by all its names, and counts it under ours', async () => {
    await show(first, 'Valley Songs', 'Kisama', 0, { startsAt: '2030-04-01T03:30:00.000Z' });
    await show(second, 'Ridge Songs', 'kohima', 0, { startsAt: '2030-04-02T03:30:00.000Z' });
    const april = { from: '2030-03-31T00:00:00Z', to: '2030-04-03T00:00:00Z' };

    for (const city of ['Kohima', 'KISAMA']) {
      expect(await names({ ...april, city })).toEqual(['Valley Songs', 'Ridge Songs']);
    }
    for (const q of ['songs in kohima', 'nagaland songs']) {
      expect(await names({ ...april, q })).toEqual(['Valley Songs', 'Ridge Songs']);
    }
    const { events, counts } = await discover({ ...april, q: 'songs' });
    expect(counts?.cities).toEqual([{ name: 'Kohima', events: 2 }]);
    // What the organizer wrote stands on the event
    expect(events[0]?.venue.city).toBe('Kisama');
  });

  it.each(['festival', 'dance'])(
    'finds a type that stands in two categories under %s',
    async (category) => {
      const { events } = await discover({ category, city: KOCHI });
      expect(events).toMatchObject([
        { name: 'Harbour Garba', type: 'garba', category: 'festival' },
      ]);
    },
  );

  it('counts each choice without itself: the other cities of a category, and the other categories of a city', async () => {
    const march = { from: '2030-03-01T00:00:00Z', to: '2030-03-05T00:00:00Z' };
    const { counts } = await discover({ ...march, city: PUNE, category: 'music' });
    expect(counts?.total).toBe(2);
    // Two organizers write it differently, and it is one city
    expect(counts?.cities.map(({ name, events }) => [name.toLowerCase(), events])).toEqual([
      [PUNE.toLowerCase(), 2],
    ]);
    expect(counts?.categories).toEqual([
      { category: 'music', events: 2 },
      { category: 'workshop', events: 1 },
    ]);

    // Garba stands in two categories
    expect((await discover({ ...march, city: KOCHI })).counts?.categories).toEqual([
      { category: 'dance', events: 1 },
      { category: 'festival', events: 1 },
    ]);
  });

  it('names a place that only its organizers know, also when nothing there matches', async () => {
    const named = async (query: Record<string, string>) =>
      (await discover(query)).counts?.cities.filter(({ events }) => events === 0);
    expect(await named({ city: PUNE.toLowerCase(), q: 'zither' })).toEqual([
      { name: expect.stringMatching(new RegExp(`^${PUNE}$`, 'i')), events: 0 },
    ]);
    expect(await named({ city: 'Call 1800 000 now' })).toEqual([]);
    expect(await named({ city: 'Bengaluru', q: 'zither' })).toEqual([]);
  });

  it('counts for the first page only', async () => {
    const { nextCursor } = await discover({ city: PUNE, limit: '1' });
    expect((await discover({ city: PUNE, limit: '1', cursor: nextCursor! })).counts).toBeNull();
  });

  it.each([
    ['soonest', ['Raga Dawn', 'Open Lab', 'Loud 100% Night']],
    ['price', ['Open Lab', 'Raga Dawn', 'Loud 100% Night']],
    // The order they were published in, turned round
    ['new', ['Loud 100% Night', 'Open Lab', 'Raga Dawn']],
  ])('goes through all pages by %s without missing or repeating one', async (sort, expected) => {
    expect(await allPages({ city: PUNE, sort })).toEqual(expected);
  });

  it.each(['soonest', 'price', 'new'])(
    'pages by %s through events that start together and cost the same',
    async (sort) => {
      expect((await allPages({ city: GOA, sort })).toSorted()).toEqual([
        'Twin One',
        'Twin Three',
        'Twin Two',
      ]);
    },
  );

  it('goes on where the last page ended, even if the price of its last event has changed since', async () => {
    const place = 'Satna-discover';
    const { event } = await show(first, 'Cheap', place, 10_000);
    await show(first, 'Middle', place, 20_000);
    await show(first, 'Dear', place, 30_000);
    const dearer = () =>
      ownerQuery('update ticket_types set price_minor = 99000 where event_id = $1', [event.id]);
    // No other is lost, and it comes again where it stands now
    expect(await allPages({ city: place, sort: 'price' }, dearer)).toEqual([
      'Cheap',
      'Middle',
      'Dear',
      'Cheap',
    ]);
  });

  it('shows an event once that starts while somebody turns the pages', async () => {
    const place = 'Rewa-discover';
    const inMinutes = (minutes: number) =>
      new Date(t.clock.now().getTime() + minutes * 60_000).toISOString();
    await show(first, 'About To Start', place, 0, {
      startsAt: inMinutes(1),
      endsAt: inMinutes(120),
      salesEndAt: inMinutes(120),
    });
    await show(first, 'In An Hour', place, 0, { startsAt: inMinutes(60) });
    const later = async () => t.clock.advance(60);
    expect(await allPages({ city: place }, later)).toEqual(['About To Start', 'In An Hour']);
  });

  it('takes the lowest of several prices', async () => {
    const { events } = await discover({ city: GOA, maxPriceMinor: '0' });
    expect(events.find(({ name }) => name === 'Twin Three')?.cheapest).toEqual({
      priceMinor: 0,
      currency: 'INR',
    });
  });

  it('counts the places of every store, once for everyone who asks at the same time, and not for long', async () => {
    const place = 'Diu-discover';
    const { event, venue } = await show(second, 'Full Boat', place, 0);
    await show(first, 'Empty Boat', place, 0);
    expect(
      (
        await second.api('POST', `/v1/events/${event.id}/holds`, {
          seatIds: [],
          generalAdmission: [{ sectionId: venue.sections[0]?.id, quantity: 50 }],
        })
      ).statusCode,
    ).toBe(201);

    const counts = vi.spyOn(t.app.get(TenantDb), 'withTenant');
    // Each asks something else, or they would all wait for one answer
    const answers = await Promise.all(
      Array.from({ length: 30 }, (_, i) => discover({ city: place, limit: String(i + 2) })),
    );
    const counted = counts.mock.calls.length;
    counts.mockRestore();

    for (const { events } of answers) {
      expect(Object.fromEntries(events.map(({ name, left }) => [name, left]))).toEqual({
        'Full Boat': 'none',
        'Empty Boat': 'many',
      });
    }
    // Once per store, and again only for whoever looked just before the first count was written down
    expect(counted).toBeLessThan(10);
    const ttl = await t.app.get<Redis>(VALKEY).ttl(`discover:left:${event.id}`);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(30);
  });

  it('finds what runs in a period, and not what ended in its first night', async () => {
    const place = 'Gokarna-discover';
    // Friday to Sunday, and Friday's party until 2 am on Saturday, in India
    await show(first, 'Three Days', place, 0, {
      startsAt: '2030-05-03T06:30:00Z',
      endsAt: '2030-05-05T15:30:00Z',
      salesEndAt: '2030-05-05T15:30:00Z',
    });
    await show(first, 'One Night', place, 0, {
      startsAt: '2030-05-03T16:30:00Z',
      endsAt: '2030-05-03T20:30:00Z',
    });
    const on = (day: number) =>
      names({
        city: place,
        from: `2030-05-0${day}T00:00:00+05:30`,
        to: `2030-05-0${day + 1}T00:00:00+05:30`,
      });

    expect(await on(2)).toEqual([]);
    expect(await on(3)).toEqual(['Three Days', 'One Night']);
    expect(await on(4)).toEqual(['Three Days']);
    expect(await on(5)).toEqual(['Three Days']);
    expect(await on(6)).toEqual([]);
  });

  it('puts what runs already after the events of the first day', async () => {
    const place = 'Hampi-discover';
    await show(first, 'Six Weeks', place, 0, {
      startsAt: '2030-06-01T06:30:00Z',
      endsAt: '2030-07-14T12:30:00Z',
      salesEndAt: '2030-07-14T12:30:00Z',
    });
    await show(first, 'Saturday Evening', place, 0, { startsAt: '2030-06-08T14:30:00Z' });
    await show(first, 'Sunday Morning', place, 0, { startsAt: '2030-06-09T04:30:00Z' });
    const ordered = ['Saturday Evening', 'Six Weeks', 'Sunday Morning'];
    const weekend = {
      city: place,
      from: '2030-06-08T00:00:00+05:30',
      to: '2030-06-10T00:00:00+05:30',
    };
    expect(await names(weekend)).toEqual(ordered);

    expect(await allPages(weekend)).toEqual(ordered);
  });

  it('says which day each event stands on, and shows a few of a full day', async () => {
    const place = 'Chanderi-discover';
    await show(first, 'Six Weeks', place, 0, {
      startsAt: '2030-08-01T06:30:00Z',
      endsAt: '2030-09-14T12:30:00Z',
      salesEndAt: '2030-09-14T12:30:00Z',
    });
    // The last one begins at half past midnight in India, so it is Sunday there
    for (const [name, startsAt] of [
      ['Sat 1', '08-10T04:30'],
      ['Sat 2', '08-10T05:30'],
      ['Sat 3', '08-10T06:30'],
      ['Sun 1', '08-10T19:00'],
    ] as const) {
      await show(first, name, place, 0, { startsAt: `2030-${startsAt}:00Z` });
    }
    const weekend = {
      city: place,
      from: '2030-08-10T00:00:00+05:30',
      to: '2030-08-12T00:00:00+05:30',
    };
    const all = await discover(weekend);
    expect(all.events.map(({ name }) => name)).toEqual([
      'Sat 1',
      'Sat 2',
      'Sat 3',
      'Six Weeks',
      'Sun 1',
    ]);
    expect(all.days).toEqual([
      { day: '2030-08-10', shown: 3, events: 3 },
      { day: null, shown: 1, events: 1 },
      { day: '2030-08-11', shown: 1, events: 1 },
    ]);

    const few = await discover({ ...weekend, perDay: '2', limit: '3' });
    expect([few.events.map(({ name }) => name), few.days, few.counts?.total]).toEqual([
      ['Sat 1', 'Sat 2', 'Six Weeks'],
      [
        { day: '2030-08-10', shown: 2, events: 3 },
        { day: null, shown: 1, events: 1 },
      ],
      5,
    ]);
    const rest = await discover({ ...weekend, perDay: '2', limit: '3', cursor: few.nextCursor! });
    expect([rest.events.map(({ name }) => name), rest.days, rest.nextCursor]).toEqual([
      ['Sun 1'],
      [{ day: '2030-08-11', shown: 1, events: 1 }],
      null,
    ]);
    expect(await allPages({ ...weekend, perDay: '2' })).toEqual([
      'Sat 1',
      'Sat 2',
      'Six Weeks',
      'Sun 1',
    ]);
    // Only a list by date has days, and only there a full one is shortened
    expect(await discover({ ...weekend, sort: 'price', perDay: '1' })).toMatchObject({
      days: null,
      events: { length: 5 },
    });
  });

  it('leaves a place for everybody on a full day before one organizer has a third', async () => {
    const place = 'Mandawa-discover';
    const at = (hour: number) => ({ startsAt: `2030-08-10T0${hour}:30:00Z` });
    for (const [hour, name] of ['First 1', 'First 2', 'First 3', 'First 4'].entries()) {
      await show(first, name, place, 0, at(hour));
    }
    await show(second, 'Second 1', place, 0, at(6));
    const few = await discover({ city: place, perDay: '3' });
    expect([few.events.map(({ name }) => name), few.days]).toEqual([
      ['First 1', 'First 2', 'Second 1'],
      [{ day: '2030-08-10', shown: 3, events: 5 }],
    ]);
    // With places to spare the third one has one too
    expect((await discover({ city: place, perDay: '4' })).events.map(({ name }) => name)).toEqual([
      'First 1',
      'First 2',
      'First 3',
      'Second 1',
    ]);
  });

  it('shortens what runs already in the same way', async () => {
    const place = 'Bidar-discover';
    for (const nth of [1, 2, 3]) {
      await show(first, `Runs ${nth}`, place, 0, {
        startsAt: `2030-08-0${nth}T06:30:00Z`,
        endsAt: '2030-09-14T12:30:00Z',
        salesEndAt: '2030-09-14T12:30:00Z',
      });
    }
    const { events, days } = await discover({
      city: place,
      from: '2030-08-10T00:00:00+05:30',
      perDay: '2',
    });
    expect([events.map(({ name }) => name), days]).toEqual([
      ['Runs 1', 'Runs 2'],
      [{ day: null, shown: 2, events: 3 }],
    ]);
  });

  it('finds one language, and says which languages and prices there are to choose from', async () => {
    const place = 'Gaya-discover';
    await show(first, 'Kavita', place, 10_000, {
      languages: ['hi'],
      type: 'poetry-and-storytelling',
    });
    await show(first, 'Both', place, 30_000, { languages: ['hi', 'en'], type: 'stand-up' });
    await show(first, 'Nobody Says', place, 0, { type: 'stand-up' });
    const { events, counts } = await discover({ city: place, language: 'en' });
    expect(events.map(({ name }) => name)).toEqual(['Both']);
    // Each choice is counted without itself
    expect(counts).toMatchObject({
      total: 1,
      languages: [
        { language: 'hi', events: 2 },
        { language: 'en', events: 1 },
      ],
      prices: { lowestMinor: 31_062, highestMinor: 31_062 },
      types: [{ type: 'stand-up', events: 1 }],
    });
    expect((await discover({ city: place, maxPriceMinor: '0' })).counts).toMatchObject({
      total: 1,
      languages: [],
      prices: { lowestMinor: 0, highestMinor: 31_062 },
    });
    // With the booking fee, as the price of the dearer one is shown
    const languagesUpTo = async (maxPriceMinor: string) =>
      (await discover({ city: place, maxPriceMinor })).counts?.languages;
    expect(await languagesUpTo('31062')).toEqual([
      { language: 'hi', events: 2 },
      { language: 'en', events: 1 },
    ]);
    expect(await languagesUpTo('31061')).toEqual([{ language: 'hi', events: 1 }]);
    expect((await discover({ city: place, category: 'comedy' })).counts?.types).toEqual([
      { type: 'stand-up', events: 2 },
      { type: 'poetry-and-storytelling', events: 1 },
    ]);
    expect((await discover({ city: place, q: 'zither' })).counts?.prices).toBeNull();
  });

  it('leaves out an event whose sale is closed', async () => {
    const place = 'Leh-discover';
    const { event } = await show(first, 'Closed Door', place, 0);
    await ownerQuery("update events set status = 'closed' where id = $1", [event.id]);
    const { events, counts } = await discover({ city: place });
    expect({
      events,
      total: counts?.total,
      listed: counts?.cities.some(({ name }) => name === place),
    }).toEqual({ events: [], total: 0, listed: false });
  });

  it('says in a word when few places are left and when none are, and forgets holds that ran out', async () => {
    // 50 places each, and one order takes up to 50
    await sell(await house('Sold House', 50));
    await house('Waiting House', 50);
    await sell(await house('Tight House', 45));
    await sell(await house('Roomy House', 44));

    expect(await words()).toEqual({
      'Sold House': 'none',
      'Waiting House': 'none',
      'Tight House': 'few',
      'Roomy House': 'many',
    });

    t.clock.advance(3_600);
    const valkey = t.app.get<Redis>(VALKEY);
    await valkey.del(await valkey.keys('discover:*'));
    expect(await words()).toMatchObject({ 'Sold House': 'none', 'Waiting House': 'many' });
  });

  it('finds one type alone, with what else there is', async () => {
    const place = 'Alwar-discover';
    await show(first, 'Fort Trek', place, 0, { type: 'treks', ...READY });
    await show(first, 'River Camp', place, 0, { type: 'camping', ...READY });
    await show(second, 'Ring of Lamps', place, 0, { type: 'garba' });
    const { events, counts } = await discover({ city: place, type: 'treks' });
    expect(events.map(({ name }) => name)).toEqual(['Fort Trek']);
    expect(counts).toMatchObject({
      total: 1,
      cities: expect.arrayContaining([{ name: place, events: 1 }]),
      categories: [
        { category: 'outdoors', events: 2 },
        { category: 'dance', events: 1 },
        { category: 'festival', events: 1 },
      ],
    });
    // Garba stands under dance as well
    expect((await discover({ city: place, category: 'dance' })).counts?.total).toBe(1);
    expect((await discover({ city: place, category: 'dance', type: 'treks' })).counts?.total).toBe(
      0,
    );
  });

  describe('suggestions', () => {
    const suggest = async (query: Record<string, string>): Promise<Json<Suggestions>> => {
      const res = await anyone.request(
        'GET',
        `/v1/discover/suggestions?${new URLSearchParams(query)}`,
      );
      expect(res.statusCode).toBe(200);
      return res.json<Json<Suggestions>>();
    };

    beforeAll(async () => {
      await show(first, 'Quasar Climb', 'Dibrugarh', 0, {
        ...READY,
        type: 'treks',
        startsAt: '2030-07-02T03:30:00.000Z',
      });
      await show(first, 'Quasar Ascent', 'Dibrugarh', 0, {
        ...READY,
        type: 'treks',
        startsAt: '2030-07-03T03:30:00.000Z',
      });
      await show(first, 'Quasar Camp', 'Dibrugarh', 0, {
        ...READY,
        type: 'camping',
        startsAt: '2030-07-04T03:30:00.000Z',
      });
      // Outings that say neither how hard they are nor what happens in the rain: in their city, and not in a list of outings
      await show(first, 'Silent Climb', 'Dibrugarh', 0, {
        type: 'treks',
        startsAt: '2030-07-05T03:30:00.000Z',
      });
      await show(first, 'Silent Slide', 'Longwa-discover', 0, {
        type: 'adventure-sports',
        startsAt: '2030-07-05T03:30:00.000Z',
      });
      await show(second, 'Quasar Night', 'Leh', 0, {
        type: 'stand-up',
        startsAt: '2030-07-01T03:30:00.000Z',
      });
      await publishedEvent(
        second.api,
        { ...standingClub(50), name: 'Somewhere Hall' },
        { name: 'Quasar Nowhere', startsAt: '2030-06-30T03:30:00.000Z' },
        0,
      );
      await show(second, 'Leh Quasar', 'Kargil', 0, {
        type: 'stand-up',
        startsAt: '2030-07-09T03:30:00.000Z',
      });
      // Has sold what it had to sell, and has nothing else
      const over = await createOrganizer(t, 'paperback');
      await approve(over);
      const { event } = await show(over, 'Quasar Past', 'Leh', 0, {
        type: 'treks',
        startsAt: '2030-06-01T03:30:00.000Z',
      });
      await ownerQuery(`UPDATE events SET status = 'closed' WHERE id = $1`, [event.id]);
      for (const [city, type] of [
        ['Zunheboto-discover', 'treks'],
        ['zunheboto-discover', 'camping'],
      ] as const) {
        await show(first, 'Hill Walk', city, 0, { ...READY, type });
      }
      t.clock.advance(16);
    });

    it('counts a kind in the city that was typed, or else in the chosen one', async () => {
      expect(await suggest({ q: 'trek dibrugarh', city: 'Leh' })).toMatchObject({
        city: 'Dibrugarh',
        kinds: [{ category: 'outdoors', type: 'treks', events: 2 }],
      });
      expect((await suggest({ q: 'treks', city: 'Leh' })).kinds[0]).toEqual({
        category: 'outdoors',
        type: 'treks',
        events: 0,
      });
      // The last word is not finished yet
      expect((await suggest({ q: 'trek di' })).kinds[0]).toMatchObject({ type: 'treks' });
    });

    it('knows cities, also by another name and without an event', async () => {
      expect((await suggest({ q: 'dibr' })).cities).toEqual([{ name: 'Dibrugarh', events: 4 }]);
      expect((await suggest({ q: 'longwa-disc' })).cities).toEqual([
        { name: 'Longwa-discover', events: 1 },
      ]);
      // Only its organizers know this one, and each writes it differently
      expect((await suggest({ q: 'zunheboto-disc' })).cities).toEqual([
        { name: expect.stringMatching(/^zunheboto-discover$/i), events: 2 },
      ]);
      expect((await suggest({ q: 'kavaratti' })).cities).toEqual([
        { name: 'Kavaratti', events: 0 },
      ]);
      expect((await suggest({ q: 'ladakh' })).cities[0]).toEqual({ name: 'Leh', events: 1 });
    });

    it('finds events by their names, those of the chosen city first, and none that is over', async () => {
      const found = async (query: Record<string, string>) =>
        (await suggest(query)).events.map(({ name }) => name);
      expect(await found({ q: 'quas' })).toEqual([
        'Quasar Nowhere',
        'Quasar Night',
        'Quasar Climb',
      ]);
      expect(await found({ q: 'quas', city: 'Dibrugarh' })).toEqual([
        'Quasar Climb',
        'Quasar Ascent',
        'Quasar Camp',
      ]);
      expect(await found({ q: 'quas', city: 'Leh' })).toEqual([
        'Quasar Night',
        'Quasar Nowhere',
        'Quasar Climb',
      ]);
      // In the city, or with its name in their own, as the search finds them
      expect(await found({ q: 'quasar leh' })).toEqual(['Quasar Night', 'Leh Quasar']);
      expect(await found({ q: 'quasar climbs' })).toEqual(['Quasar Climb']);
      expect(await found({ q: 'dibrugarh' })).toEqual([]);
      expect((await suggest({ q: 'quasar night' })).events[0]).toEqual({
        id: expect.any(String),
        name: 'Quasar Night',
        poster: null,
        startsAt: '2030-07-01T03:30:00.000Z',
        venue: { city: 'Leh', timezone: 'Asia/Kolkata' },
        store: { slug: second.slug },
      });
    });

    it('finds organizers with something on sale', async () => {
      const [store, ...others] = (await suggest({ q: 'paperb' })).stores;
      expect(others).toEqual([]);
      expect(store).toMatchObject({ name: 'paperboat org', slug: second.slug });
      expect(store!.events).toBeGreaterThan(2);
    });

    it('says what to try before anything is typed, and nothing for signs alone', async () => {
      expect(await suggest({ city: 'Dibrugarh' })).toEqual({
        city: 'Dibrugarh',
        kinds: [
          { category: 'outdoors', type: 'treks', events: 2 },
          { category: 'outdoors', type: 'camping', events: 1 },
        ],
        cities: [],
        events: [],
        stores: [],
        performers: [],
      });
      // Nothing to try there, although something is on
      expect((await suggest({ city: 'Longwa-discover' })).kinds).toEqual([]);
      expect((await suggest({ q: '?!' })).events).toEqual([]);
    });

    it('refuses more than anybody types', async () => {
      expect(
        (await anyone.request('GET', `/v1/discover/suggestions?q=${'x'.repeat(81)}`)).statusCode,
      ).toBe(400);
    });
  });

  it('tells our sitemap everything on sale, and nothing that is over or a draft', async () => {
    const all = async () =>
      (await anyone.request('GET', '/v1/discover/overview')).json<Json<OnSaleOverview>>();
    const { event } = await show(first, 'Last Call', 'Itanagar', 0, {
      startsAt: new Date(t.clock.now().getTime() + 60_000).toISOString(),
    });
    t.clock.advance(16);
    const before = await all();
    expect(before.events).toContainEqual({ store: first.slug, id: event.id });
    expect(before.groups.filter(({ city }) => city === 'Itanagar')).toEqual([
      { city: 'Itanagar', category: expect.any(String), type: null, events: 1, outings: 0 },
    ]);
    t.clock.advance(60);
    const after = await all();
    expect(after.events).not.toContainEqual({ store: first.slug, id: event.id });
    expect(after.groups.some(({ city }) => city === 'Itanagar')).toBe(false);
  });

  it('survives a sitemap that is asked for while the database is away', async () => {
    t.clock.advance(16);
    const away = vi
      .spyOn(t.app.get(TenantDb), 'asPublic')
      .mockRejectedValue(new Error('Connection terminated'));
    // An error that nobody waits for would end the process, and this test run
    expect((await anyone.request('GET', '/v1/discover/overview')).statusCode).toBe(500);
    away.mockRestore();
    const res = await anyone.request('GET', '/v1/discover/overview');
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=300');
  });

  it('asks the database once for a question that many ask, and keeps the answer for some seconds', async () => {
    const place = 'Mandu-discover';
    await show(first, 'Crowd Puller', place, 0);
    const asked = vi.spyOn(t.app.get(TenantDb), 'asPublic');
    const answers = await Promise.all(Array.from({ length: 30 }, () => discover({ city: place })));
    answers.push(await discover({ city: place }));
    const times = asked.mock.calls.length;
    asked.mockRestore();

    // The list, and what is counted beside it
    expect(times).toBe(2);
    for (const answer of answers) {
      expect(answer).toEqual(answers[0]);
    }

    await show(first, 'Newcomer', place, 0);
    expect(await names({ city: place })).toEqual(['Crowd Puller']);
    t.clock.advance(16);
    expect((await names({ city: place })).toSorted()).toEqual(['Crowd Puller', 'Newcomer']);
  });

  it('does not keep an error', async () => {
    const query = { city: 'Orchha-discover' };
    vi.spyOn(t.app.get(TenantDb), 'asPublic').mockRejectedValueOnce(
      new Error('Connection terminated'),
    );
    expect(
      (await anyone.request('GET', `/v1/discover?${new URLSearchParams(query)}`)).statusCode,
    ).toBe(500);
    expect((await discover(query)).counts?.total).toBe(0);
    vi.restoreAllMocks();
  });

  it('goes on without a wait while Valkey cannot be reached: a list, and every page of a store', async () => {
    const place = 'Daman-discover';
    await show(first, 'Forgotten Boat', place, 0);
    const valkey = t.app.get<Redis>(VALKEY);
    const { port } = valkey.options;
    valkey.options.port = 1; // nothing listens there, so the client keeps trying to reconnect, as in an outage
    valkey.disconnect(true);
    try {
      expect((await discover({ city: place })).events).toMatchObject([
        { name: 'Forgotten Boat', left: 'many' },
      ]);
      expect((await anyone.request('GET', `/v1/store/${first.slug}`)).statusCode).toBe(200);
    } finally {
      valkey.options.port = port;
      valkey.disconnect();
      await valkey.connect();
    }
    // One wait for the client to give up takes 13 to 15 seconds
  }, 10_000);

  it('never shows a draft, or an event that nobody can buy any more', async () => {
    const venue = (
      await first.api('POST', '/v1/venues', { ...standingClub(5), city: KOCHI })
    ).json<{ id: string; sections: { id: string }[] }>();
    const draft = await first.api('POST', '/v1/events', {
      venueId: venue.id,
      name: 'Secret Draft',
      startsAt: '2030-03-05T03:30:00.000Z',
      ticketTypes: [
        { name: 'Floor', priceMinor: 0, currency: 'INR', sectionIds: [venue.sections[0]?.id] },
      ],
    });
    expect(draft.statusCode).toBe(201);
    await show(first, 'Already Begun', KOCHI, 0, {
      startsAt: new Date(t.clock.now().getTime() + 60_000).toISOString(),
    });
    const inMinutes = (minutes: number) =>
      new Date(t.clock.now().getTime() + minutes * 60_000).toISOString();
    await show(first, 'Sales Ended', KOCHI, 0, {
      startsAt: inMinutes(60),
      salesEndAt: inMinutes(1),
    });
    await show(first, 'Still Selling', KOCHI, 0, {
      startsAt: inMinutes(1),
      endsAt: inMinutes(60),
      salesEndAt: inMinutes(60),
    });
    t.clock.advance(120);

    expect(await names({ city: KOCHI })).toEqual(['Still Selling', 'Harbour Garba']);
  });

  it.each([
    ['category', 'circus'],
    ['from', 'yesterday'],
    ['maxPriceMinor', '-1'],
    ['limit', '1000'],
    ['cursor', 'last'],
    [
      'cursor',
      'soonest.1800000000000.999999999999999.1800000000000.019b2f6c-0c5e-7d3a-8a53-0f5a4f3e2d1c',
    ],
    ['colour', 'red'],
  ])('refuses a %s of "%s"', async (name, value) => {
    expect((await anyone.request('GET', `/v1/discover?${name}=${value}`)).statusCode).toBe(400);
  });
});
