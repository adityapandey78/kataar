import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  type EventSetup,
  type ExplorePlace,
  indiaDay,
  type Json,
  type Shelves,
  type ShowSales,
  startOfIndiaDay,
  type VenueList,
  weekendOf,
} from '@kataar/shared';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { BookingsService } from '@/modules/inventory/services/bookings.service.js';
import { eventFor, publishedEvent, smallTheatre, standingClub } from '@test/fixtures.js';
import {
  approve,
  Client,
  createOrganizer,
  createTestApp,
  inviteMember,
  type Organizer,
  ownerQuery,
  signInWithCode,
  type TestApp,
  uniqueEmail,
} from '@test/support.js';

const HOUR_MS = 3_600_000;

/** What the listing check asks for, where an event stands on Explore, and what is counted there. */
describe('the listing check (e2e)', () => {
  let t: TestApp;
  let organizer: Organizer;

  beforeAll(async () => {
    t = await createTestApp();
    organizer = await createOrganizer(t, 'listing');
    await approve(organizer);
  });
  afterAll(() => t.app.close());

  const read = async (id: string) =>
    (await organizer.api('GET', `/v1/events/${id}`)).json<Json<EventSetup>>();
  const sales = async (id: string) =>
    (await organizer.api('GET', `/v1/events/${id}/sales`)).json<Json<ShowSales>>();
  const put = async (id: string, what: string, body: object, by = organizer) => {
    const { statusCode, json } = await by.api('PUT', `/v1/events/${id}/${what}`, body);
    return [statusCode, json<{ code?: string }>().code];
  };
  const inHours = (hours: number) =>
    new Date(t.clock.now().getTime() + hours * HOUR_MS).toISOString();
  const times = { startsAt: () => inHours(100), endsAt: () => inHours(103) };
  const onSale = (change: object = {}) =>
    publishedEvent(
      organizer.api,
      { ...smallTheatre, address: 'MG Road' },
      { startsAt: times.startsAt(), endsAt: times.endsAt(), endIsGuess: true, ...change },
      0,
    );

  describe('an end that a form has guessed', () => {
    it('is confirmed by saying it again, and is no guess from then on', async () => {
      const { event } = await onSale();
      const before = await read(event.id);
      expect([before.endIsGuess, (await sales(event.id)).endIsGuess]).toEqual([true, true]);
      expect(await put(event.id, 'end', { endsAt: before.endsAt })).toEqual([200, undefined]);
      expect(await put(event.id, 'end', { endsAt: before.endsAt })).toEqual([200, undefined]);
      expect(await read(event.id)).toMatchObject({ endsAt: before.endsAt, endIsGuess: false });
      const activity = (await organizer.owner.request('GET', '/v1/audit-events')).json<{
        data: { action: string; target: { id: string } }[];
      }>().data;
      expect(
        activity.filter(
          ({ action, target }) => action === 'event.end_said' && target.id === event.id,
        ),
      ).toHaveLength(1);
    });

    it('is put right once, takes sales along that go on until the end, and then stays', async () => {
      const end = times.endsAt();
      const { event } = await onSale({ endsAt: end, salesEndAt: end });
      const { startsAt } = await read(event.id);
      const later = new Date(Date.parse(startsAt) + 5 * HOUR_MS).toISOString();
      expect(await put(event.id, 'end', { endsAt: startsAt })).toEqual([
        422,
        'event.ends_before_start',
      ]);
      expect(await put(event.id, 'end', { endsAt: later })).toEqual([200, undefined]);
      expect(await read(event.id)).toMatchObject({
        endsAt: later,
        salesEndAt: later,
        endIsGuess: false,
      });
      expect(await put(event.id, 'end', { endsAt: inHours(120) })).toEqual([
        409,
        'event.end_is_said',
      ]);
    });

    it('leaves online sales alone that end before it', async () => {
      const { event: usual } = await onSale();
      expect(await put(usual.id, 'end', { endsAt: inHours(105) })).toEqual([200, undefined]);
      expect((await read(usual.id)).salesEndAt).toBeNull();
      const salesEndAt = inHours(99);
      const { event: early } = await onSale({ salesEndAt });
      expect(await put(early.id, 'end', { endsAt: inHours(105) })).toEqual([200, undefined]);
      expect((await read(early.id)).salesEndAt).toBe(salesEndAt);
    });

    it('is said by one of two people, and the other is told', async () => {
      const { event } = await onSale();
      const answers = [inHours(104), inHours(105)];
      const said = await Promise.all(answers.map((endsAt) => put(event.id, 'end', { endsAt })));
      expect(said.map(([status]) => status).toSorted()).toEqual([200, 409]);
      expect((await read(event.id)).endsAt).toBe(
        answers[said.findIndex(([status]) => status === 200)],
      );
    });

    it('is no way to bring the payout of a festival forward', async () => {
      const { event, venue } = await onSale({ endsAt: inHours(150), endIsGuess: false });
      expect(await put(event.id, 'end', { endsAt: inHours(101) })).toEqual([
        409,
        'event.end_is_said',
      ]);
      const created = await organizer.api(
        'POST',
        '/v1/events',
        eventFor(venue, { startsAt: inHours(100), endsAt: inHours(150), endIsGuess: true }),
      );
      expect([created.statusCode, created.json<{ code: string }>().code]).toEqual([
        422,
        'event.guess_too_long',
      ]);

      const { event: guessed } = await onSale();
      const later = await organizer.api('POST', `/v1/events/${guessed.id}/dates`, {
        dates: [{ startsAt: inHours(200), endsAt: inHours(250) }],
      });
      expect([later.statusCode, later.json<{ code: string }>().code]).toEqual([
        422,
        'event.guess_too_long',
      ]);
    });

    it('can be said for an event that never named one, until it has started', async () => {
      const { event } = await onSale({ endsAt: undefined });
      expect((await read(event.id)).endIsGuess).toBe(false);
      expect(await put(event.id, 'end', { endsAt: times.endsAt() })).toEqual([200, undefined]);

      const { event: running } = await onSale({ startsAt: inHours(1), endsAt: inHours(4) });
      await ownerQuery(
        "update events set starts_at = $2::timestamptz - interval '1 hour' where id = $1",
        [running.id, t.clock.now().toISOString()],
      );
      expect(await put(running.id, 'end', { endsAt: inHours(9) })).toEqual([
        409,
        'event.has_started',
      ]);
    });

    it('is nothing for somebody else, or for who may only look', async () => {
      const { event } = await onSale();
      const other = await createOrganizer(t, 'listing-other');
      expect((await put(event.id, 'end', { endsAt: inHours(104) }, other))[0]).toBe(404);
      const finance = await inviteMember(t, organizer, 'finance', uniqueEmail('finance'));
      expect(
        (
          await finance.request('PUT', `/v1/events/${event.id}/end`, {
            body: { endsAt: inHours(104) },
          })
        ).statusCode,
      ).toBe(403);
    });
  });

  it('knows all ages from nobody said, and refuses both at once', async () => {
    const { event, venue } = await onSale();
    expect((await sales(event.id)).allAges).toBe(false);
    const rules = { minAge: null, languages: [], terms: null };
    expect(await put(event.id, 'rules', { ...rules, allAges: true })).toEqual([200, undefined]);
    expect(await sales(event.id)).toMatchObject({ allAges: true, minAge: null });
    expect(await put(event.id, 'rules', { ...rules, minAge: 18, allAges: true })).toEqual([
      422,
      'event.age_and_all_ages',
    ]);
    // Software that knows nothing of it says so by leaving it out
    expect(await put(event.id, 'rules', { ...rules, minAge: 18 })).toEqual([200, undefined]);
    expect(await sales(event.id)).toMatchObject({
      allAges: false,
      minAge: 18,
      place: { venueId: venue.id, address: 'MG Road' },
    });
    // Unless somebody has said that all may come: new terms from it do not take that back
    expect(await put(event.id, 'rules', { ...rules, allAges: true })).toEqual([200, undefined]);
    expect(await put(event.id, 'rules', { ...rules, terms: 'No re-entry' })).toEqual([
      200,
      undefined,
    ]);
    expect(await sales(event.id)).toMatchObject({ allAges: true, terms: 'No re-entry' });
    expect(
      (await organizer.api('POST', '/v1/events', eventFor(venue, { allAges: true }))).json(),
    ).toMatchObject({ allAges: true });
    const { venues } = (await organizer.api('GET', '/v1/venues')).json<Json<VenueList>>();
    expect(venues.find(({ id }) => id === venue.id)?.address).toBe('MG Road');
  });

  describe('where it stands on Explore', () => {
    const CITY = 'Alwar-listing';
    const placeOf = async (id: string, by = organizer) => {
      t.clock.advance(16); // an answer is kept for a moment
      const answer = await by.api('GET', `/v1/events/${id}/explore`);
      return answer.statusCode === 200
        ? answer.json<{ place: Json<ExplorePlace> | null }>().place
        : answer.statusCode;
    };

    it('is told from the shelves that people see, one reason at a time', async () => {
      // To the next Wednesday, so that the whole weekend is to come
      t.clock.advance(
        ((3 - new Date(`${indiaDay(t.clock.now())}T00:00:00Z`).getUTCDay() + 7) % 7) * 86_400,
      );
      const saturday = startOfIndiaDay(weekendOf(indiaDay(t.clock.now()))[0]!).getTime();
      const others = await Promise.all(
        ['one', 'two', 'three', 'four'].map((name) => createOrganizer(t, `beside-${name}`)),
      );
      await approve(...others);
      let hour = 10;
      const show = (by: Organizer, name: string, places = 20) =>
        publishedEvent(
          by.api,
          { ...standingClub(places), name: `${name} Hall`, city: CITY },
          { name, startsAt: new Date(saturday + ++hour * HOUR_MS).toISOString() },
          90_000,
        );

      const { event: first } = await show(organizer, 'Early');
      expect(await placeOf(first.id)).toEqual({
        city: CITY,
        top: { shelf: 'weekend', miss: { why: 'few_events', events: 1 } },
      });

      for (const by of others) {
        for (const name of ['A', 'B']) {
          await show(by, `${by.slug} ${name}`);
        }
      }
      expect(await placeOf(first.id)).toEqual({
        city: CITY,
        top: { shelf: 'weekend', miss: null },
      });

      // Four stand there on a day already, and each organizer has two at most
      const { event: late } = await show(organizer, 'Late');
      expect(await placeOf(late.id)).toEqual({
        city: CITY,
        top: { shelf: 'weekend', miss: { why: 'missing', parts: ['poster', 'about', 'address'] } },
      });
      // As the page itself says
      const shelves = (
        await new Client(t.http).request('GET', `/v1/discover/shelves?city=${CITY}`)
      ).json<Json<Shelves>>();
      const there = shelves.weekend!.days.flatMap((day) => day.events.map(({ id }) => id));
      expect([there.includes(first.id), there.includes(late.id)]).toEqual([true, false]);

      const { event: small, venue } = await show(organizer, 'Small', 1);
      const buyer = await signInWithCode(t, uniqueEmail('last-place'));
      expect(
        (
          await buyer.request('POST', `/v1/store/${organizer.slug}/events/${small.id}/holds`, {
            body: { generalAdmission: [{ sectionId: venue.sections[0]!.id, quantity: 1 }] },
          })
        ).statusCode,
      ).toBe(201);
      expect(await placeOf(small.id)).toEqual({
        city: CITY,
        top: { shelf: 'weekend', miss: { why: 'sold_out' } },
      });

      const { event: next } = await publishedEvent(
        organizer.api,
        { ...standingClub(20), city: CITY },
        { startsAt: new Date(saturday + 30 * 24 * HOUR_MS).toISOString() },
        0,
      );
      expect((await placeOf(next.id)) as ExplorePlace).toMatchObject({ top: { shelf: 'fresh' } });
      t.clock.advance(8 * 86_400);
      expect(await placeOf(next.id)).toEqual({ city: CITY, top: null });
    });

    it('is nowhere for a draft, for one that stays off, and for somebody else', async () => {
      const { event, venue } = await onSale();
      expect(await placeOf(event.id)).toMatchObject({ city: null });
      const draft = (await organizer.api('POST', '/v1/events', eventFor(venue))).json<{
        id: string;
      }>();
      expect(await placeOf(draft.id)).toBeNull();
      await put(event.id, 'explore', { onExplore: false });
      expect(await placeOf(event.id)).toBeNull();
      expect(await placeOf(event.id, await createOrganizer(t, 'listing-nosy'))).toBe(404);
    });
  });

  it('counts the tickets that began on Explore, and only those that somebody still has', async () => {
    const { event, venue } = await onSale();
    const floor = venue.sections[1]!.id;
    const hold = async (quantity: number, more: object) => {
      const buyer = await signInWithCode(t, uniqueEmail('explorer'));
      const held = await buyer.request(
        'POST',
        `/v1/store/${organizer.slug}/events/${event.id}/holds`,
        { body: { generalAdmission: [{ sectionId: floor, quantity }], ...more } },
      );
      expect(held.statusCode).toBe(201);
      return { buyer, id: held.json<{ id: string }>().id };
    };
    const take = async (quantity: number, more: object) => {
      const { buyer, id } = await hold(quantity, more);
      const claimed = await buyer.request('POST', `/v1/store/${organizer.slug}/holds/${id}/claim`);
      expect(claimed.statusCode).toBe(201);
    };
    await take(2, { fromExplore: true });
    await take(1, {});
    await hold(3, { fromExplore: true });
    expect(await sales(event.id)).toMatchObject({ show: { sold: 3 }, fromExplore: 2 });

    // The box office does not come from anywhere, whatever its software says
    const desk = await organizer.api('POST', `/v1/events/${event.id}/holds`, {
      generalAdmission: [{ sectionId: floor, quantity: 5 }],
      fromExplore: true,
    });
    expect(
      (await organizer.api('POST', `/v1/holds/${desk.json<{ id: string }>().id}/confirm`))
        .statusCode,
    ).toBe(200);
    expect(await sales(event.id)).toMatchObject({ show: { sold: 8 }, fromExplore: 2 });

    const [taken] = await ownerQuery<{ id: string }>(
      'select bookings.id from bookings join holds on holds.id = hold_id where holds.event_id = $1 and from_explore',
      [event.id],
    );
    await t.app
      .get(TenantDb)
      .withTenant(organizer.orgId, (tx) =>
        t.app.get(BookingsService, { strict: false }).cancelBooking(tx, taken!.id),
      );
    expect(await sales(event.id)).toMatchObject({ show: { sold: 6 }, fromExplore: 0 });
  });
});
