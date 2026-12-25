import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { EventDetails, EventSetup, Json, ShowSales, TicketView, Visit } from '@kataar/shared';
import { publishedEvent, standingClub, type VenueResponse } from '@test/fixtures.js';
import {
  createOrganizer,
  createTestApp,
  inviteMember,
  type Organizer,
  ownerQuery,
  signInWithCode,
  type TestApp,
} from '@test/support.js';

const NOTHING_SAID: Visit = {
  level: null,
  included: [],
  notIncluded: [],
  bring: [],
  weather: null,
  openingHours: null,
  setting: null,
  forChildren: null,
};
const OF_A_TREK = {
  level: 'fitness',
  included: ['Bus from Pune', 'breakfast'],
  notIncluded: ['Lunch'],
  bring: ['2 litres of water', 'shoes with grip'],
  weather: 'may_move',
} satisfies Partial<Visit>;

/** What somebody has to know who takes part in an event or drops in to it. */
describe('questions for outings, classes and exhibitions (e2e)', () => {
  let t: TestApp;
  let organizer: Organizer;

  beforeAll(async () => {
    t = await createTestApp();
    organizer = await createOrganizer(t, 'to-visit');
  });
  afterAll(() => t.app.close());

  const show = async (change: Record<string, unknown> = {}, by = organizer) =>
    (await publishedEvent(by.api, standingClub(20), change, 0)).event.id;
  const change = (id: string, body: object, by = organizer, which = '') =>
    by.api('PUT', `/v1/events/${id}/visit${which}`, body);
  const setUp = async (id: string) =>
    (await organizer.api('GET', `/v1/events/${id}`)).json<Json<EventSetup>>();
  const seenByBuyers = async (id: string) =>
    (await t.http.inject({ method: 'GET', url: `/v1/store/${organizer.slug}/events/${id}` })).json<
      Json<EventDetails>
    >();
  const recorded = (id: string) =>
    ownerQuery<{ metadata: unknown }>(
      "select metadata from audit_events where target_id = $1 and action = 'event.visit_changed' order by id",
      [id],
    );

  it('are kept with an event, and read by buyers and on its own page', async () => {
    const id = await show({ type: 'treks', ...OF_A_TREK });
    const whole = { ...NOTHING_SAID, ...OF_A_TREK };
    expect(await setUp(id)).toMatchObject(whole);
    expect(await seenByBuyers(id)).toMatchObject(whole);
    expect(
      (await organizer.api('GET', `/v1/events/${id}/sales`)).json<Json<ShowSales>>(),
    ).toMatchObject(whole);
  });

  it('say nothing when nobody said', async () => {
    expect(await seenByBuyers(await show())).toMatchObject(NOTHING_SAID);
  });

  it('make no new version of an event that says none of it, so that what somebody read before there were these questions can still be put on sale', async () => {
    const id = await show({ type: 'treks' });
    // What was hashed then: everything up to its prices
    const hashOf = ({
      version: _version,
      performers: _performers,
      sponsors: _sponsors,
      sectionLimits: _limits,
      seriesId: _series,
      isPass: _pass,
      explore: _explore,
      stoppedBecause: _stopped,
      cancelledAt: _cancelled,
      video: _video,
      ...event
    }: Json<EventSetup>) => {
      const then = Object.entries(event).filter(([name]) => !(name in NOTHING_SAID));
      return createHash('sha256')
        .update(
          JSON.stringify(Object.fromEntries(then), (name, value: unknown) =>
            name === 'batches' ? undefined : value,
          ),
        )
        .digest('base64url');
    };
    const before = await setUp(id);
    expect(before.version).toBe(hashOf(before));
    for (const answer of [
      { level: 'easy' },
      { bring: ['water'] },
      { forChildren: false },
    ] as const) {
      const answered = (await change(id, answer)).json<Json<EventSetup>>();
      expect([answer, answered.version === before.version]).toEqual([answer, false]);
      expect((await change(id, NOTHING_SAID)).json()).toMatchObject({ version: before.version });
    }
  });

  it('can be answered while on sale, one by one, and the activity says what it was before', async () => {
    const id = await show({ type: 'treks', ...OF_A_TREK });
    const changed = await change(id, { level: 'easy', bring: [], weather: null });
    expect(changed.statusCode).toBe(200);
    expect(changed.json()).toMatchObject({
      ...NOTHING_SAID,
      included: OF_A_TREK.included,
      notIncluded: ['Lunch'],
      level: 'easy',
    });
    expect(await recorded(id)).toEqual([
      {
        metadata: {
          level: 'easy',
          levelBefore: 'fitness',
          bring: [],
          bringBefore: OF_A_TREK.bring,
          weather: null,
          weatherBefore: 'may_move',
        },
      },
    ]);
  });

  it('change nothing and leave no trace when the same is sent again, or nothing at all', async () => {
    const id = await show({ type: 'treks', ...OF_A_TREK });
    const before = await setUp(id);
    for (const body of [OF_A_TREK, {}]) {
      expect([(await change(id, body)).statusCode, await setUp(id)]).toEqual([200, before]);
    }
    expect(await recorded(id)).toEqual([]);
  });

  it('are the same for all coming dates when that is asked, and go along to new ones', async () => {
    const [startsAt, second, third] = ['2030-03-02', '2030-03-09', '2030-03-16'].map(
      (day) => `${day}T00:00:00.000Z`,
    );
    const id = await show({
      startsAt,
      moreDates: [{ startsAt: second }],
      type: 'art-and-photography',
    });
    const openingHours = 'Tue to Sun, 11:00 am to 7:00 pm. Closed on Mondays.';
    expect(
      (
        await change(
          id,
          { openingHours, setting: 'both', forChildren: true },
          organizer,
          '?dates=coming',
        )
      ).statusCode,
    ).toBe(200);
    await organizer.api('POST', `/v1/events/${id}/dates`, { dates: [{ startsAt: third }] });
    const dates = await ownerQuery(
      'select opening_hours, setting, for_children from events where series_id = $1',
      [id],
    );
    expect(dates).toEqual(
      Array(3).fill({ opening_hours: openingHours, setting: 'both', for_children: true }),
    );
  });

  it('stay as they are when a draft is sent again by software that does not know of them', async () => {
    const venue = (
      await organizer.api('POST', '/v1/venues', standingClub(5))
    ).json<VenueResponse>();
    const body = {
      venueId: venue.id,
      name: 'Fort Trek',
      startsAt: '2030-03-02T00:00:00.000Z',
      ticketTypes: [
        { name: 'Entry', priceMinor: 0, currency: 'INR', sectionIds: [venue.sections[0]!.id] },
      ],
    };
    const { id } = (
      await organizer.api('POST', '/v1/events', { ...body, type: 'treks', ...OF_A_TREK })
    ).json<{ id: string }>();
    expect(
      (
        await organizer.api('PUT', `/v1/events/${id}`, { ...body, type: 'treks', weather: null })
      ).json(),
    ).toMatchObject({ ...OF_A_TREK, weather: null });
  });

  it('are refused when they make no sense', async () => {
    const id = await show();
    for (const wrong of [
      { level: 'hard' },
      { weather: 'who_knows' },
      { setting: 'underwater' },
      { forChildren: 'yes' },
      { included: null },
      { included: 'a bus' },
      { bring: ['water', 'water'] },
      { bring: [' '] },
      { bring: ['x'.repeat(81)] },
      { notIncluded: Array.from({ length: 21 }, (_, i) => `Thing ${i}`) },
      { openingHours: ' ' },
      { openingHours: 'x'.repeat(201) },
    ]) {
      expect([wrong, (await change(id, wrong)).statusCode]).toEqual([wrong, 400]);
      expect([wrong, (await organizer.api('POST', '/v1/events', wrong)).statusCode]).toEqual([
        wrong,
        400,
      ]);
    }
    expect(await setUp(id)).toMatchObject(NOTHING_SAID);
  });

  it("are nobody else's to answer, and not for a member who may only look", async () => {
    const id = await show();
    expect(
      (await change(id, { level: 'easy' }, await createOrganizer(t, 'visit-stranger'))).statusCode,
    ).toBe(404);
    const scanner = await inviteMember(t, organizer, 'gate_staff');
    expect(
      (await scanner.request('PUT', `/v1/events/${id}/visit`, { body: { level: 'easy' } }))
        .statusCode,
    ).toBe(403);
    expect(await setUp(id)).toMatchObject(NOTHING_SAID);
  });

  it.each([
    [
      'a trek',
      { type: 'treks', ...OF_A_TREK },
      { category: 'outdoors', type: 'treks', bring: OF_A_TREK.bring, openingHours: null },
    ],
    [
      'an exhibition',
      {
        type: 'art-and-photography',
        startsAt: '2030-01-02T05:30:00.000Z',
        endsAt: '2030-02-17T13:30:00.000Z',
        openingHours: 'Every day, 11:00 am to 7:00 pm.',
      },
      {
        type: 'art-and-photography',
        openingHours: 'Every day, 11:00 am to 7:00 pm.',
        startsAt: '2030-01-02T05:30:00.000Z',
        endsAt: '2030-02-17T13:30:00.000Z',
      },
    ],
  ])(
    'stand on the ticket for %s as far as somebody needs them on the day',
    async (_what, said, needed) => {
      const id = await show(said);
      const buyer = await signInWithCode(t);
      const store = `/v1/store/${organizer.slug}`;
      const [floor] = (await seenByBuyers(id)).sections;
      const hold = await buyer.request('POST', `${store}/events/${id}/holds`, {
        body: { seatIds: [], generalAdmission: [{ sectionId: floor!.id, quantity: 1 }] },
      });
      expect(
        (await buyer.request('POST', `${store}/holds/${hold.json<{ id: string }>().id}/claim`))
          .statusCode,
      ).toBeLessThan(300);
      for (const wallet of [`${store}/tickets`, '/v1/account/tickets']) {
        const { tickets } = (await buyer.request('GET', wallet)).json<{
          tickets: Json<TicketView>[];
        }>();
        expect(tickets.map(({ event }) => event)).toEqual([
          expect.objectContaining({ id, ...needed }),
        ]);
      }
    },
  );
});
