import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  categoryOfType,
  type Discovery,
  EVENT_CATEGORIES,
  EVENT_TYPES,
  indiaDay,
  isForChildren,
  isUnderOutdoors,
  type Json,
  NIGHT_ENDS_HOUR,
  type OnSaleOverview,
  OUTING_LEVELS,
  outingLevelOf,
  settingOf,
  type Visit,
} from '@kataar/shared';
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

/** Other test files share the database, so every test here has a city of its own. */
describe('what people narrow Explore by (e2e)', () => {
  let t: TestApp;
  let anyone: Client;
  let organizer: Organizer;

  const READY = { level: 'easy', weather: 'goes_ahead' };
  const at = (day: string, hour = 6) =>
    new Date(`${day}T${String(hour).padStart(2, '0')}:00:00+05:30`).toISOString();
  const ask = async <T>(path: string, query: Record<string, string> = {}) => {
    t.clock.advance(16); // an answer is kept for a moment
    const answer = await anyone.request('GET', `/v1/${path}?${new URLSearchParams(query)}`);
    expect(answer.statusCode).toBe(200);
    return answer.json<Json<T>>();
  };
  const discover = (query: Record<string, string>) => ask<Discovery>('discover', query);
  const names = async (query: Record<string, string>) =>
    (await discover(query)).events.map(({ name }) => name);
  const show = async (
    city: string,
    name: string,
    more: Record<string, unknown> = {},
    priceMinor = 20_000,
  ) =>
    (
      await publishedEvent(
        organizer.api,
        { ...standingClub(50), name: `${name} Hall`, city },
        { name, startsAt: at('2030-02-02'), ...more },
        priceMinor,
      )
    ).event;
  /** On sale on all of these dates. */
  const series = async (
    city: string,
    name: string,
    starts: string[],
    more: Record<string, unknown>,
  ) => {
    const venue = (
      await organizer.api('POST', '/v1/venues', { ...standingClub(50), name: `${name} Hall`, city })
    ).json<VenueResponse>();
    const ticketTypes = [
      { name: 'Entry', priceMinor: 50_000, currency: 'INR', sectionIds: [venue.sections[0]!.id] },
    ];
    const made = await organizer.api('POST', '/v1/events', {
      venueId: venue.id,
      name,
      startsAt: starts[0],
      moreDates: starts.slice(1).map((startsAt) => ({ startsAt })),
      ticketTypes,
      ...more,
    });
    expect(made.statusCode).toBe(201);
    const { id } = made.json<{ id: string }>();
    expect((await organizer.api('POST', `/v1/events/${id}/publish?dates=coming`)).statusCode).toBe(
      200,
    );
    return id;
  };

  beforeAll(async () => {
    t = await createTestApp();
    anyone = new Client(t.http);
    organizer = await createOrganizer(t, 'out-and-about');
    await approve(organizer);
  });
  afterAll(() => t.app.close());

  it('has an outing under Outdoors as soon as it says how hard it is and what happens in bad weather', async () => {
    const city = 'Bhor-filters';
    await show(city, 'Ready Trek', { type: 'treks', ...READY });
    const { id } = await show(city, 'Silent Trek', { type: 'treks', level: 'easy' });
    await show(city, 'Rain or Shine', { type: 'treks', weather: 'goes_ahead' });
    // A word for classes says nothing about a hill
    await show(city, 'For Beginners', { type: 'treks', level: 'beginners', weather: 'goes_ahead' });
    await show(city, 'City Run', { type: 'runs-and-rides' });

    const outdoors = await discover({ city, category: 'outdoors' });
    expect(outdoors.events.map(({ name }) => name)).toEqual(['Ready Trek']);
    expect(outdoors.counts).toMatchObject({
      total: 1,
      types: [{ type: 'treks', events: 1 }],
      categories: [
        { category: 'outdoors', events: 1 },
        { category: 'sports', events: 1 },
      ],
      cities: expect.arrayContaining([{ name: city, events: 1 }]),
    });
    expect((await discover({ city, type: 'treks' })).counts?.total).toBe(1);
    // Everywhere else it is like any other event
    expect((await names({ city })).toSorted()).toEqual([
      'City Run',
      'For Beginners',
      'Rain or Shine',
      'Ready Trek',
      'Silent Trek',
    ]);
    expect((await discover({ city })).counts).toMatchObject({
      total: 5,
      cities: expect.arrayContaining([{ name: city, events: 5 }]),
      types: expect.arrayContaining([
        { type: 'treks', events: 1 },
        { type: 'runs-and-rides', events: 1 },
      ]),
    });
    expect(await names({ city, q: 'silent' })).toEqual(['Silent Trek']);
    expect(await names({ city, type: 'runs-and-rides' })).toEqual(['City Run']);
    const groups = async () =>
      (await ask<OnSaleOverview>('discover/overview')).groups.filter(
        (group) => group.city === city && group.type === 'treks',
      );
    expect(await groups()).toMatchObject([{ events: 4, outings: 1 }]);

    expect(
      (await organizer.api('PUT', `/v1/events/${id}/visit`, { weather: 'may_move' })).statusCode,
    ).toBe(200);
    expect((await names({ city, category: 'outdoors' })).toSorted()).toEqual([
      'Ready Trek',
      'Silent Trek',
    ]);
    expect((await discover({ city, type: 'treks' })).counts?.total).toBe(2);
    expect(await groups()).toMatchObject([{ events: 4, outings: 2 }]);
  });

  it('counts a series as one, whatever is said about one of its dates alone', async () => {
    const city = 'Purandar-filters';
    const id = await series(
      city,
      'Three Saturdays',
      [at('2030-02-02'), at('2030-02-09'), at('2030-02-16')],
      { type: 'treks', ...READY },
    );
    expect(
      (await organizer.api('PUT', `/v1/events/${id}/visit`, { weather: null })).statusCode,
    ).toBe(200);
    const treks = {
      total: 1,
      cities: expect.arrayContaining([{ name: city, events: 1 }]),
      categories: [{ category: 'outdoors', events: 1 }],
      types: [{ type: 'treks', events: 1 }],
    };
    for (const query of [{}, { category: 'outdoors' }, { type: 'treks' }] as Record<
      string,
      string
    >[]) {
      const { events, counts } = await discover({ city, ...query });
      expect([events.length, counts]).toEqual([1, expect.objectContaining(treks)]);
    }
    // Another kind on one day, which stands under Outdoors as well
    const [last] = await ownerQuery<{ id: string }>(
      'select id from events where series_id = $1 order by starts_at desc limit 1',
      [id],
    );
    expect(
      (await organizer.api('PUT', `/v1/events/${last!.id}/type`, { type: 'runs-and-rides' }))
        .statusCode,
    ).toBe(200);
    const mixed = await discover({ city });
    expect(mixed.events).toHaveLength(1);
    expect(mixed.counts).toMatchObject({
      total: 1,
      categories: [
        { category: 'outdoors', events: 1 },
        { category: 'sports', events: 1 },
      ],
    });
    expect((await discover({ city, category: 'outdoors' })).counts?.total).toBe(1);
  });

  it('finds by setting, children and level together, with a series as one, and counts each choice without itself', async () => {
    const city = 'Wai-filters';
    await series(city, 'Family Walks', [at('2030-02-02'), at('2030-02-09'), at('2030-02-16')], {
      type: 'nature-walks',
      ...READY,
      level: 'everyone',
      forChildren: true,
    });
    await show(city, 'Hard Climb', { type: 'treks', level: 'experience', weather: 'may_be_off' });
    await show(city, 'Puppets', { type: 'childrens-theatre' });
    await show(city, 'Late Laughs', { type: 'stand-up' });
    await show(city, 'Open Air Laughs', { type: 'stand-up', setting: 'outdoors' });
    await show(city, 'Tent and Field', { type: 'folk-music', setting: 'both' });
    await show(city, 'Somewhere', { type: 'folk-music' });

    expect((await names({ city, setting: 'outdoors' })).toSorted()).toEqual([
      'Family Walks',
      'Hard Climb',
      'Open Air Laughs',
      'Tent and Field',
    ]);
    expect((await names({ city, setting: 'indoors' })).toSorted()).toEqual([
      'Late Laughs',
      'Puppets',
      'Tent and Field',
    ]);
    expect((await names({ city, forChildren: 'true' })).toSorted()).toEqual([
      'Family Walks',
      'Puppets',
    ]);

    const both = await discover({ city, setting: 'outdoors', forChildren: 'true' });
    expect(both.events).toMatchObject([
      { name: 'Family Walks', level: 'everyone', series: { dates: 2 } },
    ]);
    expect(both.counts).toMatchObject({
      total: 1,
      settings: [
        { setting: 'indoors', events: 1 },
        { setting: 'outdoors', events: 1 },
      ],
      forChildren: 1,
      types: [{ type: 'nature-walks', events: 1 }],
    });
    expect((await discover({ city })).counts).toMatchObject({
      total: 7,
      settings: [
        { setting: 'indoors', events: 3 },
        { setting: 'outdoors', events: 4 },
      ],
      forChildren: 2,
      months: [],
    });

    expect(await names({ city, category: 'outdoors', level: 'experience' })).toEqual([
      'Hard Climb',
    ]);
    expect(
      await names({
        city,
        category: 'outdoors',
        level: 'everyone',
        forChildren: 'true',
        setting: 'outdoors',
        maxPriceMinor: '52000',
      }),
    ).toEqual(['Family Walks']);
    expect((await discover({ city, category: 'outdoors', level: 'easy' })).counts).toMatchObject({
      total: 0,
      forChildren: 0,
    });
  });

  it('reads a query as the pages read the event, whatever its kind is and whatever its organizer said or left out', async () => {
    const city = 'Phaltan-filters';
    const kinds = [
      ...EVENT_TYPES.map((type) => ({ type, category: categoryOfType(type) })),
      ...EVENT_CATEGORIES.map((category) => ({ type: null, category })),
    ];
    const { venue, event } = await publishedEvent(
      organizer.api,
      { ...standingClub(50), name: 'Every Kind Hall', city },
      { name: 'First of all', startsAt: at('2030-02-01') },
    );
    // Copied as rows, since there are so many. What an organizer may send is tested where it is sent
    await ownerQuery(
      `insert into events (org_id, venue_id, starts_at, status, published_at, capacity, hold_ttl_seconds, max_tickets_per_hold, name, type, category)
       select e.org_id, e.venue_id, e.starts_at, e.status, e.published_at, e.capacity, e.hold_ttl_seconds, e.max_tickets_per_hold, k.name, k.type, k.category::event_category
       from events e, unnest($2::text[], $3::text[], $4::text[]) k(name, type, category) where e.id = $1`,
      [
        event.id,
        kinds.map((_, place) => `Kind ${place}`),
        kinds.map(({ type }) => type),
        kinds.map(({ category }) => category),
      ],
    );
    await ownerQuery(
      "insert into ticket_types (org_id, event_id, name, price_minor, currency) select org_id, id, 'Entry', 0, 'INR' from events where venue_id = $1 and id <> $2",
      [venue.id, event.id],
    );
    await ownerQuery("update events set status = 'closed' where id = $1", [event.id]);

    const nothing = {
      setting: null,
      forChildren: null,
      level: null,
      weather: null,
      minAge: null,
    };
    const answers: (Pick<Visit, 'setting' | 'forChildren' | 'level' | 'weather'> & {
      minAge: number | null;
    })[] = [
      nothing,
      { ...nothing, setting: 'indoors', forChildren: false, level: 'easy' },
      { setting: 'both', forChildren: true, level: 'beginners', weather: 'may_move', minAge: 17 },
      { ...nothing, forChildren: true, minAge: 18 },
      { ...nothing, setting: 'outdoors', weather: 'goes_ahead' },
      { ...nothing, level: 'fitness', weather: 'may_be_off' },
    ];
    for (const said of answers) {
      await ownerQuery(
        'update events set setting = $2, for_children = $3, level = $4, weather = $5, min_age = $6 where venue_id = $1',
        [venue.id, said.setting, said.forChildren, said.level, said.weather, said.minAge],
      );
      const found = async (query: Record<string, string>) =>
        (await names({ city, limit: '100', ...query })).toSorted();
      const like = (rule: (event: (typeof kinds)[number] & typeof said) => boolean) =>
        kinds
          .flatMap((kind, place) => (rule({ ...kind, ...said }) ? [`Kind ${place}`] : []))
          .toSorted();
      expect(await found({ setting: 'indoors' })).toEqual(
        like((event) => ['indoors', 'both'].includes(settingOf(event) ?? '')),
      );
      expect(await found({ setting: 'outdoors' })).toEqual(
        like((event) => ['outdoors', 'both'].includes(settingOf(event) ?? '')),
      );
      expect(await found({ forChildren: 'true' })).toEqual(like(isForChildren));
      expect(await found({ category: 'outdoors' })).toEqual(like(isUnderOutdoors));
      for (const level of OUTING_LEVELS) {
        expect(await found({ level })).toEqual(like((event) => outingLevelOf(event) === level));
      }
    }
  });

  it('does not read what was said before the type was changed, and has it again when the type is put right', async () => {
    const city = 'Indapur-filters';
    const { id } = await show(city, 'Was a Trek', { type: 'treks', ...READY });
    const outdoors = () => names({ city, category: 'outdoors', level: 'easy' });
    const put = async (what: string, body: object) =>
      expect((await organizer.api('PUT', `/v1/events/${id}/${what}`, body)).statusCode).toBe(200);
    expect(await outdoors()).toEqual(['Was a Trek']);
    await put('type', { type: 'cooking' });
    expect([await outdoors(), await names({ city, level: 'easy' })]).toEqual([[], []]);
    // What our own form sends about a class, whose level was not chosen
    await put('visit', {
      included: [],
      notIncluded: [],
      bring: ['an apron'],
      setting: null,
      forChildren: null,
    });
    await put('type', { type: 'treks' });
    expect(await outdoors()).toEqual(['Was a Trek']);
  });

  describe('festivals', () => {
    const city = 'Jhansi-filters';
    beforeAll(async () => {
      await show(city, 'Over New Month', {
        type: 'music-festivals',
        startsAt: at('2030-03-30', 16),
        endsAt: at('2030-04-02', 22),
      });
      await show(city, 'Last Night', {
        type: 'celebrations',
        startsAt: at('2030-03-31', 19),
        endsAt: at('2030-04-01', 2),
      });
      await series(
        city,
        'Nine Nights',
        [at('2030-03-28', 20), at('2030-04-04', 20), at('2030-04-05', 20)],
        { type: 'garba' },
      );
      await show(city, 'In May', { type: 'fairs-and-markets', startsAt: at('2030-05-10') });
      await show(city, 'Also In May', { type: 'fairs-and-markets', startsAt: at('2030-05-11') });
    });

    it('stand by month from six on, one that runs over the end of a month in both, whatever month is asked for', async () => {
      expect((await discover({ city, category: 'festival' })).counts?.months).toEqual([]);
      await show(city, 'The Sixth', { type: 'food-festivals', startsAt: at('2030-04-20') });
      const months = [
        { month: '2030-03', events: 3 },
        { month: '2030-04', events: 3 },
        { month: '2030-05', events: 2 },
      ];
      expect((await discover({ city, category: 'festival' })).counts).toMatchObject({
        total: 6,
        months,
      });
      const april = await discover({
        city,
        category: 'festival',
        from: at('2030-04-01', 0),
        to: at('2030-05-01', 0),
      });
      expect(april.counts).toMatchObject({ total: 3, months });
      // The date it shows is the first of those in April, and all of them are there to draw
      expect(april.events.map(({ name, startsAt, dates }) => ({ name, startsAt, dates }))).toEqual([
        { name: 'Over New Month', startsAt: at('2030-03-30', 16), dates: undefined },
        {
          name: 'Nine Nights',
          startsAt: at('2030-04-04', 20),
          dates: ['2030-03-28', '2030-04-04', '2030-04-05'],
        },
        { name: 'The Sixth', startsAt: at('2030-04-20'), dates: undefined },
      ]);
      expect((await discover({ city })).counts?.months).toEqual([]);

      // Half past midnight in India is still April in London, and a fair that runs already is on this month and not when it began
      await show(city, 'First of May', {
        type: 'celebrations',
        startsAt: new Date(Date.parse(at('2030-05-01', 0)) + 30 * 60_000).toISOString(),
      });
      const running = await show(city, 'Runs Already', {
        type: 'fairs-and-markets',
        startsAt: at('2030-06-01'),
      });
      const now = t.clock.now().getTime();
      const inHours = (hours: number) => new Date(now + hours * 3_600_000).toISOString();
      await ownerQuery(
        'update events set starts_at = $2, ends_at = $3, sales_end_at = $3 where id = $1',
        [running.id, inHours(-40 * 24), inHours(NIGHT_ENDS_HOUR - 1)],
      );
      const [march, inApril, may] = months;
      expect((await discover({ city, category: 'festival' })).counts?.months).toEqual([
        { month: indiaDay(t.clock.now()).slice(0, 7), events: 1 },
        march,
        inApril,
        { ...may, events: 3 },
      ]);
      expect(
        (await discover({ city })).events.find(({ name }) => name === 'Nine Nights'),
      ).not.toHaveProperty('dates');
    });
  });

  it.each([
    { setting: 'both' },
    { setting: 'somewhere' },
    { forChildren: 'yes' },
    { level: 'beginners' },
    { picked: '1' },
  ])('refuses what is no choice: %o', async (query) => {
    expect(
      (
        await anyone.request(
          'GET',
          `/v1/discover?${new URLSearchParams(query as unknown as Record<string, string>)}`,
        )
      ).statusCode,
    ).toBe(400);
  });
});
