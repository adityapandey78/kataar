import type { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  type Discovery,
  type EventDetails,
  type EventSetup,
  type ExploreAnswer,
  indiaDay,
  type Json,
  type OnSaleOverview,
  type SeriesDates,
  type Shelves,
  startOfIndiaDay,
  type StoreHome,
  type Suggestions,
  weekendOf,
} from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { publishedEvent, standingClub, type VenueResponse } from '@test/fixtures.js';
import {
  approve,
  Client,
  createOrganizer,
  createTestApp,
  type Organizer,
  ownerQuery,
  type TestApp,
} from '@test/support.js';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** Other test files share the database, so every test here has a city of its own. */
describe('a series where people look for events (e2e)', () => {
  let t: TestApp;
  let anyone: Client;
  let organizer: Organizer;
  let other: Organizer;
  let slug: string;

  /** The `week`-th Saturday from 5 January 2030 at six in the morning in India. */
  const saturday = (week: number, hour = 6) =>
    new Date(
      Date.parse('2030-01-05T00:00:00+05:30') + week * 7 * DAY_MS + hour * HOUR_MS,
    ).toISOString();
  const ask = async <T>(path: string, query: Record<string, string> = {}) => {
    t.clock.advance(16); // an answer is kept for a moment
    const answer = await anyone.request('GET', `/v1/${path}?${new URLSearchParams(query)}`);
    expect(answer.statusCode).toBe(200);
    return answer.json<Json<T>>();
  };
  const discover = (query: Record<string, string>) => ask<Discovery>('discover', query);
  const cards = async (query: Record<string, string>) =>
    (await discover(query)).events.map(({ name, startsAt, series, left }) => ({
      name,
      startsAt,
      series,
      left,
    }));

  /** On sale on these dates, with two places on each. Answers the dates' ids, the soonest first. */
  const series = async (
    city: string,
    name: string,
    starts: string[],
    {
      by = organizer,
      house = 2,
      ...more
    }: { by?: Organizer; house?: number } & Record<string, unknown> = {},
  ) => {
    const venue = (
      await by.api('POST', '/v1/venues', { ...standingClub(house), name: `${name} Hall`, city })
    ).json<VenueResponse>();
    const [startsAt, ...rest] = starts;
    const sectionId = venue.sections[0]!.id;
    const ticketTypes = [
      { name: 'Entry', priceMinor: 50_000, currency: 'INR', sectionIds: [sectionId] },
    ];
    const made = await by.api('POST', '/v1/events', {
      venueId: venue.id,
      name,
      startsAt,
      moreDates: rest.map((one) => ({ startsAt: one })),
      ticketTypes,
      sectionLimits: house > 2 ? [{ sectionId, places: 2 }] : [],
      ...more,
    });
    expect(made.statusCode).toBe(201);
    const { id } = made.json<{ id: string }>();
    expect((await by.api('POST', `/v1/events/${id}/publish?dates=coming`)).statusCode).toBe(200);
    const dates = await ownerQuery<{ id: string }>(
      'select id from events where series_id = $1 order by starts_at',
      [id],
    );
    return { id, venue, dates: dates.map((date) => date.id) };
  };
  const single = (city: string, name: string, startsAt: string, by = other) =>
    publishedEvent(
      by.api,
      { ...standingClub(50), name: `${name} Hall`, city },
      { name, startsAt },
      20_000,
    );
  const sellOut = async ({ venue }: { venue: VenueResponse }, id: string) => {
    const hold = await organizer.api('POST', `/v1/events/${id}/holds`, {
      seatIds: [],
      generalAdmission: [{ sectionId: venue.sections[0]!.id, quantity: 2 }],
    });
    expect(hold.statusCode).toBe(201);
    expect(
      (await organizer.api('POST', `/v1/holds/${hold.json<{ id: string }>().id}/confirm`, {}))
        .statusCode,
    ).toBeLessThan(300);
  };

  beforeAll(async () => {
    t = await createTestApp();
    anyone = new Client(t.http);
    organizer = await createOrganizer(t, 'every-saturday');
    other = await createOrganizer(t, 'only-once');
    await approve(organizer, other);
    slug = (
      await ownerQuery<{ slug: string }>('select slug from organization where id = $1', [
        organizer.orgId,
      ])
    )[0]!.slug;
  });
  afterAll(() => t.app.close());

  it('is one card that says how many more dates there are, and one in every count', async () => {
    const city = 'Lonavala-series';
    const { id } = await series(
      city,
      'Fort Trek',
      Array.from({ length: 12 }, (_, week) => saturday(week)),
      { type: 'treks', level: 'easy', weather: 'goes_ahead' },
    );
    await single(city, 'One Night', saturday(3, 20));
    const found = await discover({ city });
    expect(
      found.events.map(({ name, startsAt, series: more }) => ({ name, startsAt, more })),
    ).toEqual([
      { name: 'Fort Trek', startsAt: saturday(0), more: { id, dates: 11, times: 0 } },
      { name: 'One Night', startsAt: saturday(3, 20), more: null },
    ]);
    expect(found.counts).toMatchObject({
      total: 2,
      cities: expect.arrayContaining([{ name: city, events: 2 }]),
      categories: expect.arrayContaining([{ category: 'outdoors', events: 1 }]),
      types: [{ type: 'treks', events: 1 }],
    });
    expect(found.days?.map(({ day, events }) => ({ day, events }))).toEqual([
      { day: '2030-01-05', events: 1 },
      { day: '2030-01-26', events: 1 },
    ]);
  });

  it('shows the first date with places, of those that were asked for', async () => {
    const city = 'Matheran-series';
    const made = await series(
      city,
      'Toy Train Walk',
      [0, 1, 2, 3].map((week) => saturday(week)),
    );
    await sellOut(made, made.dates[0]!);
    await sellOut(made, made.dates[1]!);
    expect(await cards({ city })).toEqual([
      {
        name: 'Toy Train Walk',
        startsAt: saturday(2),
        left: 'many',
        series: { id: made.id, dates: 1, times: 0 },
      },
    ]);
    // The second Saturday is sold out, and still what is on then
    expect(await cards({ city, from: saturday(1, 0), to: saturday(1, 24) })).toEqual([
      {
        name: 'Toy Train Walk',
        startsAt: saturday(1),
        left: 'none',
        series: { id: made.id, dates: 2, times: 0 },
      },
    ]);
    expect((await cards({ city, from: saturday(3, 0) }))[0]?.startsAt).toBe(saturday(3));
  });

  it('knows a date as sold out when its places are gone, although the venue has more', async () => {
    const city = 'Karjat-series';
    const made = await series(city, 'Small Group Walk', [saturday(0), saturday(1)], { house: 50 });
    await sellOut(made, made.dates[0]!);
    expect(await cards({ city })).toEqual([
      {
        name: 'Small Group Walk',
        startsAt: saturday(1),
        left: 'many',
        series: { id: made.id, dates: 0, times: 0 },
      },
    ]);
    const event = await ask<EventDetails>(`store/${slug}/events/${made.dates[1]}`);
    expect(event.sections.map(({ capacity }) => capacity)).toEqual([2]);
  });

  it('comes back to a date whose places were given back', async () => {
    const city = 'Kasara-series';
    const made = await series(city, 'Waterfall Walk', [saturday(0), saturday(1)]);
    const hold = await organizer.api('POST', `/v1/events/${made.dates[0]}/holds`, {
      seatIds: [],
      generalAdmission: [{ sectionId: made.venue.sections[0]!.id, quantity: 2 }],
    });
    expect((await cards({ city }))[0]?.startsAt).toBe(saturday(1));
    expect(
      (await organizer.api('DELETE', `/v1/holds/${hold.json<{ id: string }>().id}`)).statusCode,
    ).toBeLessThan(300);
    t.clock.advance(121); // so long it is passed over
    const valkey = t.app.get<Redis>(VALKEY);
    await valkey.del(await valkey.keys('discover:*'));
    expect((await cards({ city }))[0]?.startsAt).toBe(saturday(0));
  });

  it('counts times when it is all on one day, and shows its first date when nothing is left', async () => {
    const city = 'Alibaug-series';
    const made = await series(
      city,
      'Boat Round',
      [9, 11, 14].map((hour) => saturday(0, hour)),
    );
    expect(await cards({ city })).toEqual([
      {
        name: 'Boat Round',
        startsAt: saturday(0, 9),
        left: 'many',
        series: { id: made.id, dates: 0, times: 2 },
      },
    ]);
    const gone = await series(city, 'All Gone', [saturday(1), saturday(2)]);
    for (const id of gone.dates) {
      await sellOut(gone, id);
    }
    expect((await cards({ city })).find(({ name }) => name === 'All Gone')).toEqual({
      name: 'All Gone',
      startsAt: saturday(1),
      left: 'none',
      series: { id: gone.id, dates: 1, times: 0 },
    });
  });

  it('is there once on all pages together, by any order', async () => {
    const city = 'Igatpuri-series';
    await series(
      city,
      'Often',
      [0, 1, 2, 3, 4].map((week) => saturday(week)),
    );
    await single(city, 'First', saturday(1, 1));
    await single(city, 'Second', saturday(2, 1));
    for (const sort of ['soonest', 'price', 'new']) {
      const names: string[] = [];
      let cursor: string | null = null;
      do {
        const page: Json<Discovery> = await discover({
          city,
          sort,
          limit: '1',
          ...(cursor && { cursor }),
        });
        names.push(...page.events.map(({ name }) => name));
        cursor = page.nextCursor;
      } while (cursor);
      expect({ sort, names: names.toSorted() }).toEqual({
        sort,
        names: ['First', 'Often', 'Second'],
      });
    }
  });

  it('is not new again with every date that is added', async () => {
    const city = 'Panchgani-series';
    const { id, dates } = await series(city, 'Since Long Ago', [saturday(0), saturday(1)]);
    await ownerQuery(
      "update events set published_at = $2::timestamptz - interval '30 days' where series_id = $1",
      [id, t.clock.now().toISOString()],
    );
    await single(city, 'Yesterday', saturday(5));
    await organizer.api('POST', `/v1/events/${dates[0]}/dates`, {
      dates: [{ startsAt: saturday(2) }],
    });
    await organizer.api(
      'POST',
      `/v1/events/${(await ownerQuery<{ id: string }>("select id from events where series_id = $1 and status = 'draft'", [id]))[0]!.id}/publish`,
    );
    // Its first date is over by now
    await ownerQuery("update events set starts_at = now() - interval '9 days' where id = $1", [
      dates[0],
    ]);
    expect((await cards({ city, sort: 'new' })).map(({ name }) => name)).toEqual([
      'Yesterday',
      'Since Long Ago',
    ]);
  });

  it('stands once on a shelf, also when it is on both days of the weekend', async () => {
    const city = 'Mulshi-series';
    const today = new Date(`${indiaDay(t.clock.now())}T00:00:00Z`).getUTCDay();
    t.clock.advance(((3 - today + 7) % 7) * 86_400);
    const [first, last] = weekendOf(indiaDay(t.clock.now()));
    const at = (day: string, hour: number) =>
      new Date(startOfIndiaDay(day).getTime() + hour * HOUR_MS).toISOString();
    const both = await series(city, 'Lake Camp', [at(first!, 8), at(last!, 8), at(last!, 16)]);
    const others = await Promise.all(
      ['a', 'b', 'c', 'd'].map((name) => createOrganizer(t, `mulshi-${name}`)),
    );
    await approve(...others);
    await Promise.all(
      others.flatMap((by, i) => [
        single(city, `Alone ${i}`, at(first!, 10 + i), by),
        single(city, `Again ${i}`, at(last!, 10 + i), by),
      ]),
    );
    const { weekend } = await ask<Shelves>('discover/shelves', { city });
    expect(
      weekend?.days
        .flatMap(({ events }) => events.map(({ name }) => name))
        .filter((name) => name === 'Lake Camp'),
    ).toHaveLength(1);
    expect(weekend?.events).toBe(9);
    // Its organizer reads the same about each of its dates
    for (const id of both.dates) {
      const place = (await organizer.api('GET', `/v1/events/${id}/explore`)).json<
        Json<ExploreAnswer>
      >().place;
      expect(place).toEqual({ city, top: { shelf: 'weekend', miss: null } });
    }
  });

  it('is one address for our sitemap, one suggestion, and one card in its store', async () => {
    const city = 'Bhandardara-series';
    const { id, dates } = await series(
      city,
      'Firefly Night',
      [0, 1, 2].map((week) => saturday(week, 20)),
      { type: 'camping', level: 'easy', weather: 'goes_ahead' },
    );
    const all = await ask<OnSaleOverview>('discover/overview');
    expect(all.events.filter((event) => dates.includes(event.id))).toEqual([
      { store: slug, id: dates[0] },
    ]);
    expect(all.groups.filter((group) => group.city === city)).toEqual([
      { city, category: 'outdoors', type: 'camping', events: 1, outings: 1 },
    ]);
    const suggested = await ask<Suggestions>('discover/suggestions', { q: 'firefly' });
    expect(suggested.events.map((event) => event.id)).toEqual([dates[0]]);
    const store = await ask<StoreHome>(`store/${slug}`);
    expect(
      store.events
        .filter(({ name }) => name === 'Firefly Night')
        .map(({ id: shown, series: more }) => ({ shown, more })),
    ).toEqual([{ shown: dates[0], more: { id, dates: 2, times: 0 } }]);
  });

  describe('its dates', () => {
    const datesOf = (id: string) => ask<SeriesDates>(`store/${slug}/series/${id}`);

    it('are there to choose from, those that are sold out too, and none that is over or a draft', async () => {
      const made = await series(
        'Junnar-series',
        'Cave Walk',
        [0, 1, 2, 3].map((week) => saturday(week)),
      );
      await sellOut(made, made.dates[1]!);
      await organizer.api('POST', `/v1/events/${made.dates[2]}/close`);
      await organizer.api('POST', `/v1/events/${made.id}/dates`, {
        dates: [{ startsAt: saturday(4) }],
      });
      await ownerQuery("update events set starts_at = now() - interval '9 days' where id = $1", [
        made.dates[0],
      ]);
      const { dates, passes } = await datesOf(made.id);
      expect(dates.map(({ id, status, left }) => ({ id, status, left }))).toEqual([
        { id: made.dates[1], status: 'on_sale', left: 'none' },
        { id: made.dates[2], status: 'closed', left: 'many' },
        { id: made.dates[3], status: 'on_sale', left: 'many' },
      ]);
      expect(passes).toEqual([]);
      const event = await ask<EventDetails>(`store/${slug}/events/${made.dates[3]}`);
      expect(event).toMatchObject({ seriesId: made.id, isPass: false });
    });

    it('stand with a pass for all of them, which Explore and the store do not show by itself', async () => {
      const city = 'Vadodara-series';
      const made = await series(
        city,
        'Garba Nights',
        [0, 1, 2].map((night) =>
          new Date(Date.parse(saturday(0, 19)) + night * DAY_MS).toISOString(),
        ),
        { house: 50 },
      );
      const pass = (
        await organizer.api('POST', '/v1/events', {
          venueId: made.venue.id,
          name: 'All three nights',
          passFor: made.id,
          startsAt: saturday(0, 19),
          endsAt: saturday(0, 72),
          ticketTypes: [
            {
              name: 'Pass',
              priceMinor: 120_000,
              currency: 'INR',
              sectionIds: [made.venue.sections[0]!.id],
            },
          ],
          sectionLimits: [{ sectionId: made.venue.sections[0]!.id, places: 40 }],
        })
      ).json<{ id: string }>();
      expect((await datesOf(made.id)).passes).toEqual([]);
      await organizer.api('POST', `/v1/events/${pass.id}/publish`);
      expect((await datesOf(made.id)).passes).toMatchObject([
        {
          id: pass.id,
          name: 'All three nights',
          left: 'many',
          cheapest: { priceMinor: 124_248, currency: 'INR' },
        },
      ]);
      expect(await cards({ city })).toEqual([
        {
          name: 'Garba Nights',
          startsAt: saturday(0, 19),
          left: 'many',
          series: { id: made.id, dates: 2, times: 0 },
        },
      ]);
      expect((await ask<StoreHome>(`store/${slug}`)).events.map(({ name }) => name)).not.toContain(
        'All three nights',
      );
      const setup = (await organizer.api('GET', `/v1/events/${pass.id}`)).json<Json<EventSetup>>();
      expect(setup).toMatchObject({ onExplore: true, explore: { state: 'off', reason: null } });
      expect(await ask<EventDetails>(`store/${slug}/events/${pass.id}`)).toMatchObject({
        seriesId: made.id,
        isPass: true,
      });
    });

    it('are not found in another store, or for an event that stands alone', async () => {
      const made = await series('Nashik-series', 'Vineyard Run', [saturday(0), saturday(1)]);
      const alone = await single('Nashik-series', 'Alone', saturday(0), organizer);
      const status = async (path: string) =>
        (await anyone.request('GET', `/v1/store/${path}`)).statusCode;
      const theirs = (
        await ownerQuery<{ slug: string }>('select slug from organization where id = $1', [
          other.orgId,
        ])
      )[0]!.slug;
      expect(await status(`${slug}/series/${made.id}`)).toBe(200);
      expect(await status(`${theirs}/series/${made.id}`)).toBe(404);
      expect(await status(`${slug}/series/${alone.event.id}`)).toBe(404);
    });
  });
});
