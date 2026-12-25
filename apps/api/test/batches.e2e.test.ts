import { sql } from 'drizzle-orm';
import { Client as Database } from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import {
  ADMISSION_HEADER,
  ADMISSION_MS,
  toBuyerPrice,
  type DiscoveredEvent,
  type Discovery,
  type EventDetails,
  type EventSetup,
  type Json,
  importTokenKey,
  type OrderView,
  type ShowSales,
  signToken,
  type StoreHome,
} from '@kataar/shared';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { countFreeInBatches } from '@/modules/inventory/repositories/batch-buckets.js';
import { loadBatchesByType } from '@/modules/inventory/repositories/batches.js';
import { BookingsService } from '@/modules/inventory/services/bookings.service.js';
import { InventoryService } from '@/modules/inventory/services/inventory.service.js';
import { standingClub, type VenueResponse } from '@test/fixtures.js';
import {
  approve,
  type Client,
  createOrganizer,
  createTestApp,
  type Organizer,
  ownerQuery,
  signInWithCode,
  type TestApp,
  testEnv,
} from '@test/support.js';

const HOUR = 3600;
/** No other test file has events here. */
const CITY = 'Nashik';
/** So many tickets at an organizer's price, as a buyer pays for them. */
const full = (priceMinor: number, tickets = 1) => toBuyerPrice(priceMinor).priceMinor * tickets;

interface BatchBody {
  name: string;
  priceMinor: number;
  opensAt?: string;
  endsAt?: string;
  endsNow?: boolean;
  quantity?: number;
}

describe('tickets that go on sale in batches (e2e)', () => {
  let t: TestApp;
  let organizer: Organizer;
  let club: VenueResponse;

  beforeAll(async () => {
    t = await createTestApp();
    organizer = await createOrganizer(t, 'batches');
    await approve(organizer);
    club = (
      await organizer.api('POST', '/v1/venues', { ...standingClub(200), city: CITY })
    ).json<VenueResponse>();
  });
  afterAll(() => t.app.close());

  const inHours = (hours: number) =>
    new Date(t.clock.now().getTime() + hours * HOUR * 1000).toISOString();
  const bodyOf = (batches: BatchBody[], more: object = {}) => ({
    venueId: club.id,
    name: 'Batches Night',
    startsAt: inHours(240),
    ticketTypes: [
      {
        name: 'Floor',
        priceMinor: batches.at(-1)?.priceMinor ?? 279_900,
        currency: 'INR',
        sectionIds: [club.sections[0]!.id],
        batches,
      },
    ],
    ...more,
  });
  const create = async (batches: BatchBody[], more: object = {}) => {
    const answer = await organizer.api('POST', '/v1/events', bodyOf(batches, more));
    if (answer.statusCode !== 201) {
      throw new Error(answer.body);
    }
    return answer.json<Json<EventSetup>>();
  };
  const onSale = async (batches: BatchBody[], more: object = {}) => {
    const { id } = await create(batches, more);
    const answer = await organizer.api('POST', `/v1/events/${id}/publish`);
    if (answer.statusCode !== 200) {
      throw new Error(answer.body);
    }
    return id;
  };
  const places = (quantity: number) => ({
    generalAdmission: [{ sectionId: club.sections[0]!.id, quantity }],
  });
  const hold = async (
    by: Client,
    eventId: string,
    quantity: number,
    more: object = {},
    headers = {},
  ) => {
    const answer = await by.request('POST', `/v1/store/${organizer.slug}/events/${eventId}/holds`, {
      body: { ...places(quantity), ...more },
      headers,
    });
    return {
      http: answer.statusCode,
      ...answer.json<{
        id: string;
        code?: string;
        totalMinor?: number;
        details?: Record<string, unknown>;
      }>(),
    };
  };
  const atTheDoor = async (eventId: string, quantity: number) => {
    const answer = await organizer.api('POST', `/v1/events/${eventId}/holds`, places(quantity));
    return {
      http: answer.statusCode,
      ...answer.json<{ id: string; code?: string; totalMinor?: number }>(),
    };
  };
  const venueWith = async (names: string[], capacity: number) =>
    (
      await organizer.api('POST', '/v1/venues', {
        name: 'Hall',
        timezone: 'Asia/Kolkata',
        city: CITY,
        sections: names.map((name) => ({ name, kind: 'general_admission', capacity })),
      })
    ).json<VenueResponse>();
  const confirm = async (holdId: string) =>
    (await organizer.api('POST', `/v1/holds/${holdId}/confirm`)).json<{ id: string }>().id;
  const free = async (eventId: string) =>
    (await organizer.api('GET', `/v1/events/${eventId}/availability`)).json<{
      sections: { available: number }[];
    }>().sections[0]!.available;
  const page = async (eventId: string) =>
    (await t.http.inject({ url: `/v1/store/${organizer.slug}/events/${eventId}` })).json<
      Json<EventDetails>
    >();
  const store = async (eventId: string) =>
    (await t.http.inject({ url: `/v1/store/${organizer.slug}` }))
      .json<Json<StoreHome>>()
      .events.find(({ id }) => id === eventId);
  const explore = async (query = '') =>
    (await t.http.inject({ url: `/v1/discover?city=${CITY}&limit=50${query}` })).json<
      Json<Discovery>
    >().events;
  const pricesOf = async (holdId: string) =>
    (await organizer.api('GET', `/v1/orders/${holdId}`))
      .json<Json<OrderView>>()
      .lines.map(({ priceMinor }) => priceMinor);

  /** Does something in the middle of `run`: when the first query with all these words in it has been answered, and before `run` hears the answer. */
  const onceAnswered = async <T>(
    words: string[],
    act: () => Promise<void> | void,
    run: () => Promise<T>,
  ): Promise<T> => {
    const { query } = Database.prototype;
    let isDone = false;
    const queries = vi.spyOn(Database.prototype, 'query').mockImplementation(async function (
      this: Database,
      ...asked: unknown[]
    ) {
      const answer = await Reflect.apply(query, this, asked);
      const text = JSON.stringify(asked);
      if (!isDone && words.every((word) => text.includes(word))) {
        isDone = true;
        await act();
      }
      return answer;
    } as never);
    try {
      return await run();
    } finally {
      queries.mockRestore();
    }
  };

  const early = (more: Partial<BatchBody> = {}): BatchBody => ({
    name: 'Early bird',
    priceMinor: 199_900,
    endsAt: inHours(24),
    ...more,
  });
  const regular = (more: Partial<BatchBody> = {}): BatchBody => ({
    name: 'Regular',
    priceMinor: 279_900,
    ...more,
  });

  describe('are set up', () => {
    it('with the event, and come back as they were sent', async () => {
      const batches = [early(), regular({ opensAt: inHours(48) })];
      const event = await create(batches);
      expect(event.ticketTypes[0]?.batches).toEqual([
        { ...batches[0], opensAt: null, quantity: null },
        { ...batches[1], endsAt: null, quantity: null },
      ]);
      expect((await create([])).ticketTypes[0]?.batches).toEqual([]);
    });

    it('and changed with a draft, which is another version then', async () => {
      const event = await create([early(), regular()]);
      const answer = await organizer.api(
        'PUT',
        `/v1/events/${event.id}`,
        bodyOf([early({ priceMinor: 100_000 }), regular()]),
      );
      const changed = answer.json<Json<EventSetup>>();
      expect(changed.ticketTypes[0]?.batches.map(({ priceMinor }) => priceMinor)).toEqual([
        100_000, 279_900,
      ]);
      expect(changed.version).not.toBe(event.version);
      expect(
        (await organizer.api('PUT', `/v1/events/${event.id}`, bodyOf([]))).json<Json<EventSetup>>()
          .ticketTypes[0]?.batches,
      ).toEqual([]);
    });

    it.each<[string, () => BatchBody[], number, string | undefined]>([
      [
        'a price that falls',
        () => [early({ priceMinor: 300_000 }), regular()],
        422,
        'batch.price_falls',
      ],
      [
        'one that would be over when sales open',
        () => [early({ endsAt: inHours(-1) }), regular()],
        422,
        'batch.ends_before_sales',
      ],
      [
        'one after the start',
        () => [early(), regular({ opensAt: inHours(241) })],
        422,
        'batch.after_sales',
      ],
      [
        'as many tickets as there are places',
        () => [early({ quantity: 200 }), regular()],
        422,
        'batch.too_many',
      ],
      ['a number that is not whole', () => [early({ quantity: 1.5 }), regular()], 400, undefined],
      [
        'more than ten',
        () => [
          ...Array.from({ length: 10 }, (_, n) =>
            early({ name: `Batch ${n}`, endsAt: inHours(n + 1) }),
          ),
          regular(),
        ],
        400,
        undefined,
      ],
      ['a name of nothing', () => [early({ name: ' ' }), regular()], 400, undefined],
    ])('but not with %s', async (_what, batches, http, code) => {
      const answer = await organizer.api('POST', '/v1/events', bodyOf(batches()));
      expect([answer.statusCode, answer.json<{ code?: string }>().code]).toEqual([http, code]);
    });

    it('so that the opening cannot move behind the first of them', async () => {
      const id = await onSale([early({ endsAt: inHours(3) }), regular()], {
        salesOpenAt: inHours(2),
      });
      const move = async (hours: number) =>
        (
          await organizer.api('PUT', `/v1/events/${id}/opening`, {
            salesOpenAt: inHours(hours),
            waitingRoom: false,
          })
        ).json<{ code?: string }>().code;
      expect(await move(4)).toBe('batch.ends_before_sales');
      expect(await move(1)).toBeUndefined();
    });

    it('on any date it is moved for, and says on which, so that no early bird is over before somebody could have it', async () => {
      const week = 7 * 24;
      const startsAt = inHours(2 * week);
      const batches = [early({ endsAt: inHours(week) }), regular()];
      const { id: first } = await create(batches, {
        startsAt,
        salesOpenAt: inHours(1),
        moreDates: [1, 2].map((n) => ({ startsAt: inHours((2 + n) * week) })),
      });
      expect(
        (await organizer.api('POST', `/v1/events/${first}/publish?dates=coming`)).statusCode,
      ).toBe(200);
      const dates = await ownerQuery<{ id: string }>(
        'select id from events where series_id = $1 order by starts_at',
        [first],
      );
      const openings = async () =>
        (
          await ownerQuery<{ opens: string }>(
            'select sales_open_at::text as opens from events where series_id = $1 order by starts_at',
            [first],
          )
        ).map(({ opens }) => opens);
      const before = await openings();

      const postpone = () =>
        organizer.api('PUT', `/v1/events/${dates[2]!.id}/opening?dates=coming`, {
          salesOpenAt: inHours(week + 24),
          waitingRoom: false,
        });
      const refused = await postpone();
      const day = new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'long',
        timeZone: 'Asia/Kolkata',
      }).format(new Date(startsAt));
      expect([refused.statusCode, refused.json()]).toMatchObject([
        422,
        {
          code: 'batch.ends_before_sales',
          message: expect.stringContaining(day),
          details: { batch: 'Early bird', ticketType: 'Floor', eventId: first, startsAt },
        },
      ]);
      expect(await openings()).toEqual(before);

      const later = [early({ endsAt: inHours(week + 48) }), regular()];
      expect(
        (
          await organizer.api('PUT', `/v1/events/${first}/batches`, {
            ticketType: 'Floor',
            batches: later,
          })
        ).statusCode,
      ).toBe(200);
      expect((await postpone()).statusCode).toBe(200);
    });

    it('and a draft that waited past the first of them does not go on sale before that is put right', async () => {
      const { id } = await create([early({ endsAt: inHours(1) }), regular()], {
        salesOpenAt: inHours(0.5),
      });
      t.clock.advance(2 * HOUR);
      const publish = async () =>
        (await organizer.api('POST', `/v1/events/${id}/publish`)).json<{ code?: string }>().code;
      expect(await publish()).toBe('batch.ends_before_sales');
      expect(
        (await organizer.api('PUT', `/v1/events/${id}`, bodyOf([early(), regular()]))).statusCode,
      ).toBe(200);
      expect(await publish()).toBeUndefined();
    });
  });

  describe('one after the other', () => {
    it('sell at their price, and nobody pays more than they have seen without being asked', async () => {
      const id = await onSale([early(), regular()]);
      const [first, second] = [await signInWithCode(t), await signInWithCode(t)];
      expect(await hold(first, id, 4, { expectedTotalMinor: full(199_900, 4) })).toMatchObject({
        http: 201,
        totalMinor: 799_600,
      });

      t.clock.advance(24 * HOUR);
      const before = await free(id);
      const [batch] = (await page(id)).batches;
      expect(await hold(second, id, 4, { expectedTotalMinor: full(199_900, 4) })).toMatchObject({
        http: 409,
        code: 'hold.price_changed',
        details: {
          totalMinor: full(279_900, 4),
          currency: 'INR',
          over: [{ id: batch!.id, name: 'Early bird', because: 'ended', left: 0 }],
        },
      });
      expect(await free(id)).toBe(before);
      expect(await hold(second, id, 4, { expectedTotalMinor: full(279_900, 4) })).toMatchObject({
        http: 201,
        totalMinor: 1_119_600,
      });
    });

    it('ask about the smallest rise too, with the price that the page then shows', async () => {
      const id = await onSale([early({ priceMinor: 279_800 }), regular()]);
      const buyer = await signInWithCode(t);
      const totalOnPage = async () => (await page(id)).sections[0]!.priceMinor * 2;
      const seen = await totalOnPage();
      t.clock.advance(24 * HOUR);
      const now = await totalOnPage();
      expect(now).toBeGreaterThan(seen);
      expect(await hold(buyer, id, 2, { expectedTotalMinor: now - 1 })).toMatchObject({
        http: 409,
        code: 'hold.price_changed',
        details: { totalMinor: now },
      });
      expect(await hold(buyer, id, 2, { expectedTotalMinor: now })).toMatchObject({ http: 201 });
    });

    it('refuse a total that cannot be right at once, whoever else is taking tickets of the same batch', async () => {
      const id = await onSale([
        early({ endsAt: inHours(1) }),
        early({ name: 'Second', priceMinor: 249_900, endsAt: undefined, quantity: 5 }),
        regular(),
      ]);
      const buyer = await signInWithCode(t);
      t.clock.advance(HOUR);
      // Whoever waits for this row waits until Postgres takes it away from here, and then the last line fails
      const someone = new Database({
        connectionString: inject('ownerDatabaseUrl'),
        idle_in_transaction_session_timeout: 5_000,
      });
      someone.on('error', () => {});
      await someone.connect();
      try {
        await someone.query('begin');
        await someone.query('select 1 from batch_buckets where event_id = $1 for update', [id]);
        expect(await hold(buyer, id, 1, { expectedTotalMinor: full(199_900) })).toMatchObject({
          http: 409,
          code: 'hold.price_changed',
          details: { totalMinor: full(249_900), over: [{ name: 'Early bird', because: 'ended' }] },
        });
        await someone.query('commit');
      } finally {
        await someone.end();
      }
    });

    it('go on to the one after a batch that the door has emptied before it opened', async () => {
      const id = await onSale([
        early({ quantity: 3, endsAt: undefined }),
        early({
          name: 'Second',
          priceMinor: 249_900,
          endsAt: undefined,
          quantity: 2,
          opensAt: inHours(48),
        }),
        regular(),
      ]);
      await atTheDoor(id, 2);
      expect(await atTheDoor(id, 2)).toMatchObject({ http: 201, totalMinor: 2 * 249_900 });
      expect(await hold(await signInWithCode(t), id, 2)).toMatchObject({
        http: 201,
        totalMinor: 2 * 279_900,
      });
    });

    it('can be free at first, which nobody has to pay for later without a word', async () => {
      const id = await onSale([
        early({ name: 'Free', priceMinor: 0, endsAt: undefined, quantity: 1 }),
        regular(),
      ]);
      const [first, second] = [await signInWithCode(t), await signInWithCode(t)];
      const free = await hold(first, id, 1, { expectedTotalMinor: 0 });
      expect(free).toMatchObject({ http: 201, totalMinor: 0 });
      expect(await hold(second, id, 1, { expectedTotalMinor: 0 })).toMatchObject({
        http: 409,
        code: 'hold.price_changed',
        details: { totalMinor: full(279_900) },
      });
      const claimed = await first.request(
        'POST',
        `/v1/store/${organizer.slug}/holds/${free.id}/claim`,
      );
      expect(claimed.json()).toMatchObject({ holdId: free.id });
      expect(await pricesOf(free.id)).toEqual([0]);
    });

    it('cost what they cost for whoever sends no total, and less than expected is fine', async () => {
      const id = await onSale([early(), regular()]);
      const buyer = await signInWithCode(t);
      const cheaper = await hold(buyer, id, 1, { expectedTotalMinor: full(279_900) });
      expect(cheaper).toMatchObject({ http: 201, totalMinor: 199_900 });
      await buyer.request('DELETE', `/v1/store/${organizer.slug}/holds/${cheaper.id}`);
      t.clock.advance(24 * HOUR);
      expect(await hold(buyer, id, 1)).toMatchObject({ http: 201, totalMinor: 279_900 });
    });

    it('leave the price of a hold and of a ticket alone', async () => {
      const id = await onSale([early({ endsAt: inHours(0.05) }), regular()]);
      const sale = await atTheDoor(id, 2);
      t.clock.advance(300);
      expect((await organizer.api('POST', `/v1/holds/${sale.id}/confirm`)).json()).toMatchObject({
        totalMinor: 399_800,
      });
      const later = await atTheDoor(id, 1);
      await organizer.api('POST', `/v1/holds/${later.id}/confirm`);
      expect([await pricesOf(sale.id), await pricesOf(later.id)]).toEqual([
        [199_900, 199_900],
        [279_900],
      ]);
    });

    it('are read from the hold for a ticket that the version before this one has sold, which wrote none on it', async () => {
      const [batched, plain] = [await onSale([early(), regular()]), await onSale([])];
      const sales = [await atTheDoor(batched, 2), await atTheDoor(plain, 1)];
      for (const { id } of sales) {
        await confirm(id);
      }
      await ownerQuery('update tickets set price_minor = null where event_id = any($1)', [
        [batched, plain],
      ]);
      expect([await pricesOf(sales[0]!.id), await pricesOf(sales[1]!.id)]).toEqual([
        [199_900, 199_900],
        [279_900],
      ]);
    });

    it('sell nothing online between two of them, while the door goes on at the next price', async () => {
      const id = await onSale([early(), regular({ opensAt: inHours(48) })]);
      const buyer = await signInWithCode(t);
      t.clock.advance(24 * HOUR);
      const opensAt = (await page(id)).batches[1]!.opensAt;
      expect(await hold(buyer, id, 1)).toMatchObject({
        http: 409,
        code: 'hold.between_batches',
        details: { opensAt },
      });
      expect(await atTheDoor(id, 1)).toMatchObject({ http: 201, totalMinor: 279_900 });
      t.clock.advance(24 * HOUR);
      expect(await hold(buyer, id, 1)).toMatchObject({ http: 201, totalMinor: 279_900 });
    });

    it('need a new turn in the waiting room after a time without sales', async () => {
      const id = await onSale([early(), regular({ opensAt: inHours(48) })], { waitingRoom: true });
      const buyer = await signInWithCode(t);
      const buyerId = (await buyer.request('GET', '/v1/auth/get-session')).json<{
        user: { id: string };
      }>().user.id;
      const key = await importTokenKey(testEnv().GATE_SECRET);
      const turnAt = async (began: number) => ({
        [ADMISSION_HEADER]: await signToken(key, {
          purpose: 'admission',
          eventId: id,
          buyerId,
          number: null,
          until: began + ADMISSION_MS,
        }),
      });
      t.clock.advance(48 * HOUR);
      const opened = Date.parse((await page(id)).batches[1]!.opensAt!);
      expect(await hold(buyer, id, 1, {}, await turnAt(opened - 1))).toMatchObject({
        http: 409,
        code: 'hold.not_admitted',
      });
      expect(await hold(buyer, id, 1, {}, await turnAt(opened))).toMatchObject({ http: 201 });
    });
  });

  describe('with a number of tickets', () => {
    const fifty = (more: Partial<BatchBody> = {}): BatchBody => ({
      name: 'Early bird',
      priceMinor: 199_900,
      quantity: 50,
      ...more,
    });
    const refund = (bookingId: string) =>
      t.app
        .get(TenantDb)
        .withTenant(organizer.orgId, (tx) =>
          t.app.get(BookingsService).cancelBooking(tx, bookingId),
        );
    const soldOut = async (eventId: string) => (await page(eventId)).batches[0]!.soldOut;

    it('sell those, and whoever comes next is asked whether the next price is fine', async () => {
      const id = await onSale([fifty(), regular()]);
      await atTheDoor(id, 10);
      for (let sale = 0; sale < 3; sale++) {
        await atTheDoor(id, 10);
      }
      await atTheDoor(id, 7);
      const buyer = await signInWithCode(t);
      const [batch] = (await page(id)).batches;
      expect(batch).toMatchObject({ quantity: 50, soldOut: false });
      const asked = { http: 409, code: 'hold.price_changed' };
      const why = (because: string, left: number) => ({
        over: [{ id: batch!.id, name: 'Early bird', because, left }],
      });
      expect(await hold(buyer, id, 4, { expectedTotalMinor: full(199_900, 4) })).toMatchObject({
        ...asked,
        details: { totalMinor: full(279_900, 4), ...why('too_few', 3) },
      });
      const three = await hold(buyer, id, 3, { expectedTotalMinor: full(199_900, 3) });
      expect(three).toMatchObject({ http: 201, totalMinor: 599_700 });
      expect(await soldOut(id)).toBe(true);
      expect((await page(id)).sections[0]?.priceMinor).toBe(full(279_900));
      expect(
        await hold(await signInWithCode(t), id, 1, { expectedTotalMinor: full(199_900) }),
      ).toMatchObject({ ...asked, details: { totalMinor: full(279_900), ...why('sold_out', 0) } });

      // Let go, they are there again
      await buyer.request('DELETE', `/v1/store/${organizer.slug}/holds/${three.id}`);
      expect(await soldOut(id)).toBe(false);
      expect(await hold(buyer, id, 3, { expectedTotalMinor: full(199_900, 3) })).toMatchObject({
        http: 201,
      });
    });

    it('get back what is in a hold that ran out, and not what is refunded', async () => {
      const id = await onSale([fifty({ quantity: 6 }), regular()]);
      const sale = await atTheDoor(id, 4);
      const bookingId = await confirm(sale.id);
      await atTheDoor(id, 2);
      expect(await soldOut(id)).toBe(true);
      await refund(bookingId);
      expect(await soldOut(id)).toBe(true);
      expect(await atTheDoor(id, 1)).toMatchObject({ totalMinor: 279_900 });
      t.clock.advance(HOUR);
      expect(await atTheDoor(id, 2)).toMatchObject({ totalMinor: 399_800 });
      expect(await soldOut(id)).toBe(true);
    });

    it('that are gone before the next one opens leave nothing on sale until then', async () => {
      const opensAt = inHours(48);
      const id = await onSale([fifty({ quantity: 6 }), regular({ opensAt })]);
      const buyer = await signInWithCode(t);
      expect(await hold(buyer, id, 7)).toMatchObject({
        http: 409,
        code: 'hold.too_few_in_batch',
        details: { left: 6, opensAt },
      });
      expect((await hold(buyer, id, 6)).http).toBe(201);
      expect(await page(id)).toMatchObject({
        nextTicketsAt: opensAt,
        sections: [{ priceMinor: full(279_900) }],
      });
      expect(await hold(await signInWithCode(t), id, 1)).toMatchObject({
        http: 409,
        code: 'hold.between_batches',
        details: { opensAt },
      });
      t.clock.advance(HOUR);
      expect(await hold(await signInWithCode(t), id, 1)).toMatchObject({
        http: 201,
        totalMinor: 199_900,
      });
    });

    it('that were not sold in time stay on sale with the next one', async () => {
      const id = await onSale([fifty({ quantity: 150, endsAt: inHours(24) }), regular()]);
      t.clock.advance(24 * HOUR);
      expect(await free(id)).toBe(200);
      expect(await atTheDoor(id, 10)).toMatchObject({ totalMinor: 2_799_000 });
    });

    it('are never more than there are when 300 want one at the same time, and all of them are sold', async () => {
      const id = await onSale([fifty(), regular()]);
      const answers = await Promise.all(Array.from({ length: 300 }, () => atTheDoor(id, 1)));
      const prices = Map.groupBy(answers, ({ http, code, totalMinor }) =>
        http === 201 ? totalMinor : code,
      );
      expect([
        prices.get(199_900)?.length,
        prices.get(279_900)?.length,
        prices.get('hold.sold_out')?.length,
      ]).toEqual([50, 150, 100]);
      expect(await soldOut(id)).toBe(true);
    });

    it('are counted right over more than one bucket: 300 buyers for 250 of them, and none too many', async () => {
      const hall = (
        await organizer.api('POST', '/v1/venues', { ...standingClub(600), city: CITY })
      ).json<VenueResponse>();
      const id = await onSale([], {
        venueId: hall.id,
        ticketTypes: [
          {
            name: 'Floor',
            priceMinor: 279_900,
            currency: 'INR',
            sectionIds: [hall.sections[0]!.id],
            batches: [fifty({ quantity: 250 }), regular()],
          },
        ],
      });
      const answers = await Promise.all(
        Array.from({ length: 300 }, () =>
          organizer.api('POST', `/v1/events/${id}/holds`, {
            generalAdmission: [{ sectionId: hall.sections[0]!.id, quantity: 1 }],
          }),
        ),
      );
      const prices = Map.groupBy(
        answers,
        (answer) => answer.json<{ totalMinor?: number }>().totalMinor,
      );
      expect([prices.get(199_900)?.length, prices.get(279_900)?.length, prices.size]).toEqual([
        250, 50, 2,
      ]);
      expect(
        await ownerQuery(
          'select sum(held)::int as held, count(*)::int as buckets from batch_buckets where event_id = $1',
          [id],
        ),
      ).toEqual([{ held: 250, buckets: 3 }]);
      expect(await soldOut(id)).toBe(true);
    });

    it('have too few for an order that only two buckets together could fill, and are full once both are empty', async () => {
      const hall = (
        await organizer.api('POST', '/v1/venues', { ...standingClub(600), city: CITY })
      ).json<VenueResponse>();
      const floor = hall.sections[0]!.id;
      const id = await onSale([], {
        venueId: hall.id,
        ticketTypes: [
          {
            name: 'Floor',
            priceMinor: 279_900,
            currency: 'INR',
            sectionIds: [floor],
            batches: [fifty({ quantity: 200 }), regular()],
          },
        ],
      });
      const take = async (quantity: number, seen = 199_900) =>
        (
          await organizer.api('POST', `/v1/events/${id}/holds`, {
            generalAdmission: [{ sectionId: floor, quantity }],
            expectedTotalMinor: seen * quantity,
          })
        ).json<{ id: string; code?: string; details?: object }>();
      // Seven at a time leave two in each hundred
      for (let sale = 0; sale < 28; sale++) {
        expect((await take(7)).code).toBeUndefined();
      }
      expect(
        await ownerQuery('select capacity - held as left from batch_buckets where event_id = $1', [
          id,
        ]),
      ).toEqual([{ left: 2 }, { left: 2 }]);
      expect(await take(4)).toMatchObject({
        code: 'hold.price_changed',
        details: { over: [{ because: 'too_few', left: 2 }] },
      });
      const states = [await soldOut(id)];
      const pair = await take(2);
      states.push(await soldOut(id));
      await take(2);
      states.push(await soldOut(id));
      await organizer.api('DELETE', `/v1/holds/${pair.id}`);
      states.push(await soldOut(id));
      expect(states).toEqual([false, false, true, false]);
    });

    it('are counted over all sections of a ticket type, beside one that has none, and each ticket keeps its own price', async () => {
      const three = (
        await organizer.api('POST', '/v1/venues', {
          name: 'Three',
          timezone: 'Asia/Kolkata',
          city: CITY,
          sections: ['Left', 'Balcony', 'Right'].map((name) => ({
            name,
            kind: 'general_admission',
            capacity: 20,
          })),
        })
      ).json<VenueResponse>();
      const [left, balcony, right] = three.sections.map(({ id }) => id);
      const ticketTypes = [
        { name: 'Balcony', priceMinor: 500_000, currency: 'INR', sectionIds: [balcony] },
        {
          name: 'Floor',
          priceMinor: 279_900,
          currency: 'INR',
          sectionIds: [left, right],
          batches: [fifty({ quantity: 5 }), regular()],
        },
      ];
      const id = await onSale([], { venueId: three.id, ticketTypes });
      const order = async (by: Client, expectedTotalMinor: number) =>
        (
          await by.request('POST', `/v1/store/${organizer.slug}/events/${id}/holds`, {
            body: {
              generalAdmission: [
                [right, 1],
                [balcony, 1],
                [left, 2],
              ].map(([sectionId, quantity]) => ({ sectionId, quantity })),
              expectedTotalMinor,
            },
          })
        ).json<{
          id: string;
          code?: string;
          totalMinor?: number;
          bookingFeeMinor?: number;
          details?: object;
        }>();
      const [first, second] = [await signInWithCode(t), await signInWithCode(t)];
      const early3 = full(199_900, 3) + full(500_000);
      const held = await order(first, early3);
      expect(held).toMatchObject({
        totalMinor: 3 * 199_900 + 500_000,
        bookingFeeMinor: early3 - 3 * 199_900 - 500_000,
      });
      expect(
        await ownerQuery('select quantity from hold_batches where hold_id = $1', [held.id]),
      ).toEqual([{ quantity: 3 }]);

      const [batch] = (await page(id)).batches;
      const now = full(279_900, 3) + full(500_000);
      expect(await order(second, early3)).toMatchObject({
        code: 'hold.price_changed',
        details: {
          totalMinor: now,
          over: [{ id: batch!.id, name: 'Early bird', because: 'too_few', left: 2 }],
        },
      });
      const later = await order(second, now);
      expect(later).toMatchObject({ totalMinor: 3 * 279_900 + 500_000 });
      for (const [buyer, sale] of [
        [first, held],
        [second, later],
      ] as const) {
        const checkout = await buyer.request('GET', `/v1/store/${organizer.slug}/holds/${sale.id}`);
        expect(checkout.json()).toMatchObject({
          totalMinor: sale.totalMinor,
          bookingFeeMinor: sale.bookingFeeMinor,
        });
        await ownerQuery('update holds set buyer_id = null where id = $1', [sale.id]); // the door confirms it, which a buyer's payment does otherwise
        await confirm(sale.id);
      }
      expect((await pricesOf(held.id)).toSorted((a, b) => a - b)).toEqual([
        199_900, 199_900, 199_900, 500_000,
      ]);
      expect((await pricesOf(later.id)).toSorted((a, b) => a - b)).toEqual([
        279_900, 279_900, 279_900, 500_000,
      ]);
    });

    it('sell the last one to one of 20 buyers who have all seen its price, and the others hold nothing', async () => {
      const id = await onSale([fifty({ quantity: 1 }), regular()]);
      const buyers = await Promise.all(Array.from({ length: 20 }, () => signInWithCode(t)));
      const answers = await Promise.all(
        buyers.map((buyer) => hold(buyer, id, 1, { expectedTotalMinor: full(199_900) })),
      );
      expect(answers.map(({ http, code }) => code ?? http).toSorted()).toEqual([
        201,
        ...Array.from({ length: 19 }, () => 'hold.price_changed'),
      ]);
      expect(
        await ownerQuery(
          'select count(*)::int as holds, (select sum(held)::int from ga_buckets where event_id = $1) as places from holds where event_id = $1',
          [id],
        ),
      ).toEqual([{ holds: 1, places: 1 }]);
    });

    it('count a hold once that is paid for and let go many times at once', async () => {
      const id = await onSale([fifty({ quantity: 5 }), regular()]);
      const { id: held } = await atTheDoor(id, 5);
      await Promise.all(
        Array.from({ length: 24 }, (_, n) =>
          n % 2 === 0
            ? organizer.api('POST', `/v1/holds/${held}/confirm`)
            : organizer.api('DELETE', `/v1/holds/${held}`),
        ),
      );
      const [counts] = await ownerQuery<{ held: number; sold: number; status: string }>(
        'select held, sold, (select status from holds where id = $2) as status from batch_buckets where event_id = $1',
        [id, held],
      );
      expect([
        { held: 0, sold: 5, status: 'confirmed' },
        { held: 0, sold: 0, status: 'released' },
      ]).toContainEqual(counts);
      expect(await soldOut(id)).toBe(counts!.sold === 5);
    });

    it('serve everybody when buyers want the same two ticket types in opposite order, and some let go', async () => {
      const four = await venueWith(['1', '2', '3', '4'], 400);
      const [first, second, third, fourth] = four.sections.map(({ id }) => id).toSorted();
      // In the order of the sections, half of the buyers come to the outer type first and the others to the inner one
      const ticketTypes = Object.entries({ Outer: [first, fourth], Inner: [second, third] }).map(
        ([name, sectionIds]) => ({
          name,
          priceMinor: 279_900,
          currency: 'INR',
          sectionIds,
          batches: [fifty({ quantity: 30 }), regular()],
        }),
      );
      const id = await onSale([], { venueId: four.id, ticketTypes });
      const [front, back] = [
        [first, second],
        [third, fourth],
      ].map((sections) => sections.map((sectionId) => ({ sectionId, quantity: 1 })));
      const answers = await Promise.all(
        Array.from({ length: 120 }, async (_, n) => {
          const answer = await organizer.api('POST', `/v1/events/${id}/holds`, {
            generalAdmission: n % 2 === 0 ? front : back,
          });
          if (n % 3 === 0) {
            await organizer.api('DELETE', `/v1/holds/${answer.json<{ id: string }>().id}`);
          }
          return answer.statusCode;
        }),
      );
      expect(new Set(answers)).toEqual(new Set([201]));
      expect(
        (await page(id)).batches.filter(({ quantity }) => quantity).map((batch) => batch.soldOut),
      ).toEqual(
        (
          await ownerQuery<{ full: boolean }>(
            'select sum(capacity - held - sold) = 0 as full from batch_buckets where event_id = $1 group by batch_id order by batch_id',
            [id],
          )
        ).map(({ full }) => full),
      );
    });
  });

  describe('are shown', () => {
    it('on the page with their list, and everywhere with the price that counts now', async () => {
      const id = await onSale([early(), regular({ opensAt: inHours(48) })]);
      const seen = async () => {
        const [details, card, found] = [
          await page(id),
          await store(id),
          (await explore()).find((event) => event.id === id),
        ];
        return [
          details.sections[0]?.priceMinor,
          card?.cheapest.priceMinor,
          found?.cheapest.priceMinor,
          details.nextTicketsAt,
          card?.nextTicketsAt,
          found?.nextTicketsAt,
        ];
      };
      const opensAt = (await page(id)).batches[1]!.opensAt;
      expect((await page(id)).batches).toMatchObject([
        { name: 'Early bird', ...toBuyerPrice(199_900) },
        { name: 'Regular', ...toBuyerPrice(279_900), opensAt },
      ]);
      const [cheap, dear] = [full(199_900), full(279_900)];
      expect(await seen()).toEqual([cheap, cheap, cheap, null, null, null]);
      t.clock.advance(24 * HOUR);
      expect(await seen()).toEqual([dear, dear, dear, opensAt, opensAt, opensAt]);
      t.clock.advance(24 * HOUR);
      expect(await seen()).toEqual([dear, dear, dear, null, null, null]);
    });

    it('at the lowest price that somebody can buy at now', async () => {
      const two = await venueWith(['Front', 'Back'], 50);
      const type = (name: string, section: number, batches: BatchBody[]) => ({
        name,
        priceMinor: batches.at(-1)!.priceMinor,
        currency: 'INR',
        sectionIds: [two.sections[section]!.id],
        batches,
      });
      const ticketTypes = [
        type('Front', 0, [regular({ priceMinor: 500_000 })]),
        type('Back', 1, [
          early({ priceMinor: 50_000 }),
          regular({ priceMinor: 60_000, opensAt: inHours(48) }),
        ]),
      ];
      const id = await onSale([], { venueId: two.id, ticketTypes });
      const price = async () => (await store(id))?.cheapest.priceMinor;
      const cheap = async () =>
        (await explore('&maxPriceMinor=100000')).some(
          (event: Json<DiscoveredEvent>) => event.id === id,
        );
      expect([await price(), await cheap()]).toEqual([full(50_000), true]);
      t.clock.advance(24 * HOUR);
      expect([await price(), await cheap(), (await store(id))?.nextTicketsAt]).toEqual([
        full(500_000),
        false,
        null,
      ]);
      t.clock.advance(24 * HOUR);
      expect([await price(), await cheap()]).toEqual([full(60_000), true]);
    });
  });

  describe('for the waiting room', () => {
    const quantity = (more: Partial<BatchBody> = {}): BatchBody => ({
      name: 'Early bird',
      priceMinor: 199_900,
      quantity: 2,
      ...more,
    });
    const openingOf = (eventId: string) =>
      t.app
        .get(InventoryService)
        .loadOpening(organizer.orgId, eventId, { salesOpenAt: null, holdTtlSeconds: 480 });

    it('are counted by their ids, because every event with a room is counted every two seconds', async () => {
      const id = await onSale([quantity(), regular()]);
      const scans = await t.app.get(TenantDb).withTenant(organizer.orgId, async (tx) => {
        // What this connection did a moment ago counts here too, so only the difference says something
        const counted = async () =>
          (
            await tx.execute<{ whole: number; byId: number }>(
              sql`select seq_scan::int as whole, idx_scan::int as "byId" from pg_stat_xact_user_tables where relname = 'batch_buckets'`,
            )
          ).rows[0]!;
        await tx.execute(sql`set local enable_seqscan = off`);
        const before = await counted();
        await loadBatchesByType(tx, id, t.clock.now());
        await countFreeInBatches(tx, id);
        const after = await counted();
        return { whole: after.whole - before.whole, isById: after.byId > before.byId };
      });
      expect(scans).toEqual({ whole: 0, isById: true });
    });

    it('are not over for good when somebody takes the last ticket while they are counted', async () => {
      const id = await onSale([quantity({ quantity: 1 }), regular({ opensAt: inHours(48) })]);
      let taken: number | undefined;
      const opening = await onceAnswered(
        ['batch_buckets', id],
        async () => {
          taken = (await atTheDoor(id, 1)).http;
        },
        () => openingOf(id),
      );
      expect(opening).toEqual({ at: null, isFirst: true, placesLeft: 0 });
      expect(taken).toBe(201);
      expect(await openingOf(id)).toEqual({ at: null, isFirst: true, placesLeft: 0 });
    });
  });

  describe('on an event that is on sale', () => {
    const change = async (
      eventId: string,
      batches: BatchBody[],
      { by = organizer, ...more }: { by?: Organizer; ticketType?: string; version?: string } = {},
    ) => {
      const answer = await by.api('PUT', `/v1/events/${eventId}/batches`, {
        ticketType: 'Floor',
        batches,
        ...more,
      });
      return { http: answer.statusCode, ...answer.json<Json<EventSetup> & { code?: string }>() };
    };
    const few = (more: Partial<BatchBody> = {}): BatchBody => ({
      name: 'Early bird',
      priceMinor: 199_900,
      quantity: 2,
      ...more,
    });
    const second = (more: Partial<BatchBody> = {}): BatchBody => ({
      name: 'Second release',
      priceMinor: 249_900,
      quantity: 3,
      ...more,
    });

    it('can be changed and added to until they open, and sell like that', async () => {
      const id = await onSale([few(), regular({ opensAt: inHours(48) })]);
      const opensAt = inHours(24);
      const changed = await change(id, [
        few(),
        second({ opensAt }),
        regular({ priceMinor: 300_000 }),
      ]);
      expect(changed).toMatchObject({
        http: 200,
        ticketTypes: [
          {
            priceMinor: 300_000,
            batches: [
              { name: 'Early bird' },
              { name: 'Second release', opensAt, quantity: 3 },
              { name: 'Regular', opensAt: null },
            ],
          },
        ],
      });
      expect(
        await ownerQuery(
          "select metadata from audit_events where target_id = $1 and action = 'event.batches_changed'",
          [id],
        ),
      ).toMatchObject([
        {
          metadata: {
            ticketType: 'Floor',
            before: [
              { name: 'Early bird', quantity: 2 },
              { name: 'Regular', priceMinor: 279_900 },
            ],
            after: [
              { name: 'Early bird' },
              { name: 'Second release', opensAt, quantity: 3 },
              { name: 'Regular', priceMinor: 300_000 },
            ],
          },
        },
      ]);

      expect(await atTheDoor(id, 2)).toMatchObject({ totalMinor: 399_800 });
      expect(await hold(await signInWithCode(t), id, 1)).toMatchObject({
        http: 409,
        code: 'hold.between_batches',
        details: { opensAt },
      });
      t.clock.advance(24 * HOUR);
      // What nobody paid for came back
      expect(await atTheDoor(id, 2)).toMatchObject({ totalMinor: 399_800 });
      expect(await hold(await signInWithCode(t), id, 3)).toMatchObject({
        http: 201,
        totalMinor: 749_700,
      });
      expect(await hold(await signInWithCode(t), id, 1)).toMatchObject({
        http: 201,
        totalMinor: 300_000,
      });
      expect(
        await change(id, [few(), second({ opensAt }), regular({ priceMinor: 400_000 })]),
      ).toMatchObject({ http: 409, code: 'batch.already_open' });
    });

    it('stay as they are once buyers could have them, or somebody at the door has', async () => {
      const id = await onSale([few(), second(), regular()]);
      const open = { http: 409, code: 'batch.already_open' };
      expect(await change(id, [few({ priceMinor: 100_000 }), second(), regular()])).toMatchObject(
        open,
      );
      expect(await change(id, [second(), regular()])).toMatchObject(open);
      expect((await change(id, [few(), regular()])).http).toBe(200);

      const later = await onSale([few(), second(), regular()], { salesOpenAt: inHours(24) });
      expect((await change(later, [few({ quantity: 4 }), regular()])).http).toBe(200);
      const { id: letGo } = await atTheDoor(later, 1);
      const taken = { http: 409, code: 'batch.already_sold' };
      expect(await change(later, [few({ quantity: 5 }), regular()])).toMatchObject(taken);
      await organizer.api('DELETE', `/v1/holds/${letGo}`);
      expect((await change(later, [few({ quantity: 5 }), regular()])).http).toBe(200);
      // Nobody has pressed anything, and the time of this one is over
      await atTheDoor(later, 1);
      t.clock.advance(HOUR);
      expect((await change(later, [few({ quantity: 6 }), regular()])).http).toBe(200);
      expect(await atTheDoor(later, 6)).toMatchObject({ totalMinor: 6 * 199_900 });
    });

    it('keep their name, price, number and place once the door has sold one, and their times can still change until they open', async () => {
      const id = await onSale([few({ endsAt: inHours(48) }), second(), regular()], {
        salesOpenAt: inHours(24),
      });
      const { id: sold } = await atTheDoor(id, 1);
      await confirm(sold);
      const taken = { http: 409, code: 'batch.already_sold' };
      for (const first of [
        few({ priceMinor: 100_000 }),
        few({ quantity: 3 }),
        few({ name: 'Earliest' }),
        second(),
      ]) {
        expect(await change(id, [first, regular()])).toMatchObject(taken);
      }

      const opening = (hours: number) =>
        organizer.api('PUT', `/v1/events/${id}/opening`, {
          salesOpenAt: inHours(hours),
          waitingRoom: false,
        });
      expect((await opening(72)).json()).toMatchObject({
        code: 'batch.ends_before_sales',
        details: { batch: 'Early bird' },
      });
      expect(
        (
          await change(id, [
            few({ endsAt: inHours(96) }),
            second({ priceMinor: 230_000 }),
            regular(),
          ])
        ).http,
      ).toBe(200);
      expect((await opening(72)).statusCode).toBe(200);

      // It is still the same batch, with one of its two tickets gone
      t.clock.advance(73 * HOUR);
      expect(await pricesOf(sold)).toEqual([199_900]);
      expect(await hold(await signInWithCode(t), id, 1)).toMatchObject({
        http: 201,
        totalMinor: 199_900,
      });
      expect(await hold(await signInWithCode(t), id, 1)).toMatchObject({
        http: 201,
        totalMinor: 230_000,
      });
      expect(
        await change(id, [
          few({ endsAt: inHours(48) }),
          second({ priceMinor: 230_000 }),
          regular(),
        ]),
      ).toMatchObject({ http: 409, code: 'batch.already_open' });
    });

    it('stay for good once somebody has them from online, also when a ticket of the one before comes back', async () => {
      const endsAt = inHours(48);
      const batches = [few({ quantity: 1 }), second({ endsAt }), regular()];
      const laterSecond = [few({ quantity: 1 }), second({ opensAt: inHours(168) }), regular()];
      const changes = async (id: string) =>
        (await organizer.api('GET', `/v1/events/${id}/sales`))
          .json<Json<ShowSales>>()
          .batches.map(({ mayChange }) => mayChange);
      // The last early one is only held, so the second release is on sale, until the hold has run out
      const [bought, letGo] = await Promise.all([onSale(batches), onSale(batches)]);
      for (const id of [bought, letGo]) {
        await atTheDoor(id, 1);
        const buyer = await signInWithCode(t);
        const { id: holdId, totalMinor } = await hold(buyer, id, 1);
        expect(totalMinor).toBe(249_900);
        if (id === bought) {
          await confirm(holdId);
        } else {
          await buyer.request('DELETE', `/v1/store/${organizer.slug}/holds/${holdId}`);
        }
      }
      t.clock.advance(HOUR);

      expect(await change(bought, laterSecond)).toMatchObject({
        http: 409,
        code: 'batch.already_open',
      });
      expect(await changes(bought)).toEqual(['quantity_and_end', 'quantity_and_end', 'all']);
      expect(
        (
          await change(bought, [
            few({ quantity: 1 }),
            second({ endsAt }),
            regular({ priceMinor: 300_000 }),
          ])
        ).http,
      ).toBe(200);
      // Nobody has any of it, so it is like any other that is still to come
      expect((await change(letGo, batches)).http).toBe(200);
      expect(await changes(letGo)).toEqual(['quantity_and_end', 'all', 'all']);
      expect((await change(letGo, laterSecond)).http).toBe(200);

      // Somebody who wants two buys them of the next one, while the last early one is still on sale
      const group = await onSale(batches);
      const { id: two, totalMinor } = await hold(await signInWithCode(t), group, 2);
      expect(totalMinor).toBe(499_800);
      await confirm(two);
      expect(await change(group, laterSecond)).toMatchObject({
        http: 409,
        code: 'batch.already_open',
      });
    });

    describe('while buyers can have them', () => {
      const orderFor = async (eventId: string, tickets: number) =>
        hold(await signInWithCode(t), eventId, tickets);
      const batchesOf = async (eventId: string) =>
        (await organizer.api('GET', `/v1/events/${eventId}/sales`)).json<Json<ShowSales>>().batches;

      it('can have more tickets, at the price that buyers know', async () => {
        const id = await onSale([few(), regular()]);
        await orderFor(id, 1);
        expect((await change(id, [few({ quantity: 5 }), regular()])).http).toBe(200);
        expect(await orderFor(id, 4)).toMatchObject({ http: 201, totalMinor: 4 * 199_900 });
        expect(await orderFor(id, 1)).toMatchObject({ http: 201, totalMinor: 279_900 });
      });

      it('can have fewer, down to what is sold or being paid for, and are over with that', async () => {
        const id = await onSale([few({ quantity: 50 }), regular()]);
        await confirm((await orderFor(id, 2)).id);
        await orderFor(id, 1);
        expect(await change(id, [few({ quantity: 2 }), regular()])).toMatchObject({
          http: 409,
          code: 'batch.fewer_than_taken',
          details: { batch: 'Early bird', taken: 3 },
        });
        expect((await change(id, [few({ quantity: 3 }), regular()])).http).toBe(200);
        expect(await orderFor(id, 1)).toMatchObject({ http: 201, totalMinor: 279_900 });
        expect((await batchesOf(id))[0]).toMatchObject({
          quantity: 3,
          sold: 2,
          held: 1,
          soldOut: true,
          mayChange: 'nothing',
        });
      });

      it('keep every ticket that is counted when their number changes over several buckets', async () => {
        const id = await onSale([few({ quantity: 150 }), regular()]);
        const held = await Promise.all(Array.from({ length: 30 }, () => atTheDoor(id, 4)));
        expect(held.every(({ http }) => http === 201)).toBe(true);
        const counted = () =>
          ownerQuery(
            'select sum(capacity)::int as capacity, sum(held + sold)::int as taken from batch_buckets where event_id = $1',
            [id],
          );
        for (const quantity of [190, 130, 120]) {
          expect((await change(id, [few({ quantity }), regular()])).http).toBe(200);
          expect(await counted()).toEqual([{ capacity: quantity, taken: 120 }]);
        }
      });

      it('can end later, sooner or at once, and whoever is paying keeps the price', async () => {
        const id = await onSale([few({ quantity: 50, endsAt: inHours(24) }), regular()]);
        expect(
          (await change(id, [few({ quantity: 50, endsAt: inHours(48) }), regular()])).http,
        ).toBe(200);
        t.clock.advance(30 * HOUR);
        const paying = await orderFor(id, 1);
        expect(paying).toMatchObject({ http: 201, totalMinor: 199_900 });

        expect((await change(id, [few({ quantity: 50, endsNow: true }), regular()])).http).toBe(
          200,
        );
        expect(await orderFor(id, 1)).toMatchObject({ http: 201, totalMinor: 279_900 });
        await confirm(paying.id);
        expect(await pricesOf(paying.id)).toEqual([199_900]);
        const [ended] = await batchesOf(id);
        expect(ended).toMatchObject({ sold: 1, mayChange: 'nothing' });
        expect(Date.parse(ended!.endsAt!)).toBeLessThanOrEqual(t.clock.now().getTime());
      });

      it('that have no number end at once too, and get none', async () => {
        const id = await onSale([early(), regular()]);
        t.clock.advance(HOUR);
        expect(await change(id, [early({ quantity: 20 }), regular()])).toMatchObject({
          http: 409,
          code: 'batch.already_open',
        });
        expect((await change(id, [early({ endsNow: true }), regular()])).http).toBe(200);
        expect(await orderFor(id, 1)).toMatchObject({ http: 201, totalMinor: 279_900 });
      });

      it('keep their name, price and opening', async () => {
        const opensAt = inHours(-1);
        const id = await onSale([few({ opensAt }), regular()]);
        const refused = { http: 409, code: 'batch.already_open' };
        for (const first of [
          few({ opensAt, name: 'Earliest' }),
          few({ opensAt, priceMinor: 100 }),
          few({ opensAt: inHours(5) }),
          few(),
        ]) {
          expect(await change(id, [first, regular()])).toMatchObject(refused);
        }
      });

      it('do not end in the past by mistake, and only what is on sale can end at once', async () => {
        const id = await onSale([few({ endsAt: inHours(24) }), second(), regular()]);
        t.clock.advance(2 * HOUR);
        expect(await change(id, [few({ endsAt: inHours(-1) }), second(), regular()])).toMatchObject(
          { http: 422, code: 'batch.end_has_passed' },
        );
        expect(
          await change(id, [few({ endsAt: inHours(22) }), second({ endsNow: true }), regular()]),
        ).toMatchObject({ http: 422, code: 'batch.not_on_sale' });
      });

      it('sell no more than their new number while buyers come in, and lose nobody who has one', async () => {
        for (let round = 0; round < 5; round++) {
          const id = await onSale([few({ quantity: 40 }), regular()]);
          const [changed, ...sales] = await Promise.all([
            change(id, [few({ quantity: 15 }), regular()]),
            ...Array.from({ length: 30 }, () => atTheDoor(id, 1)),
          ]);
          expect([200, 409]).toContain(changed.http);
          expect(
            sales.filter(({ http }) => http !== 201).every(({ code }) => code === 'busy.retry'),
          ).toBe(true);
          const earlyOnes = sales.filter(({ totalMinor }) => totalMinor === 199_900).length;
          const [counted] = await ownerQuery(
            'select sum(capacity)::int as capacity, sum(held)::int as held from batch_buckets where event_id = $1',
            [id],
          );
          expect(counted).toEqual({ capacity: changed.http === 200 ? 15 : 40, held: earlyOnes });
        }
      });
    });

    it('stay once they have ended too, and nobody is asked for a later end', async () => {
      const endsAt = inHours(2);
      const id = await onSale([few(), second({ endsAt }), regular()]);
      t.clock.advance(3 * HOUR);
      // It never had its turn, because nobody wanted an early one
      expect(
        (await change(id, [few(), second({ endsAt }), regular({ priceMinor: 300_000 })])).http,
      ).toBe(200);
      const later = [few(), second({ endsAt: inHours(5) }), regular({ priceMinor: 300_000 })];
      expect(await change(id, later)).toMatchObject({ http: 409, code: 'batch.already_open' });
    });

    it('are saved over nobody else: of two people who opened the same form, the second is told, and nothing changes', async () => {
      const id = await onSale([few(), second(), regular()]);
      const read = async () =>
        (await organizer.api('GET', `/v1/events/${id}`)).json<Json<EventSetup>>();
      const { version } = await read();
      const saved = await change(id, [few(), second({ quantity: 4 }), regular()], { version });
      expect([saved.http, saved.version === version]).toEqual([200, false]);
      const stale = { http: 409, code: 'event.changed' };
      expect(
        await change(id, [few(), second({ quantity: 6 }), regular()], { version }),
      ).toMatchObject(stale);
      expect((await read()).ticketTypes).toEqual(saved.ticketTypes);

      // At the same moment too
      const both = await Promise.all(
        [7, 8].map((quantity) =>
          change(id, [few(), second({ quantity }), regular()], { version: saved.version }),
        ),
      );
      const [won, lost] = both.toSorted((one, other) => one.http - other.http);
      expect([won!.http, lost]).toMatchObject([200, stale]);
      expect((await read()).ticketTypes).toEqual(won!.ticketTypes);
      // Software that sends none replaces whatever is there, as before
      expect((await change(id, [few(), second(), regular()])).http).toBe(200);
    });

    it('are checked like those of a draft, and against the clock', async () => {
      const id = await onSale([few(), second(), regular()]);
      expect((await change(id, [few(), second({ priceMinor: 100 }), regular()])).code).toBe(
        'batch.price_falls',
      );
      expect((await change(id, [few(), second({ quantity: 198 }), regular()])).code).toBe(
        'batch.too_many',
      );
      expect((await change(id, [])).http).toBe(400);
      t.clock.advance(2 * HOUR);
      expect((await change(id, [few(), second({ endsAt: inHours(-1) }), regular()])).code).toBe(
        'batch.over_before_it_opens',
      );
    });

    it('belong to a ticket that has batches, of an event that is on sale', async () => {
      const id = await onSale([]);
      expect((await change(id, [regular()])).code).toBe('batch.one_price');
      expect((await change(id, [regular()], { ticketType: 'Balcony' })).code).toBe(
        'batch.unknown_ticket_type',
      );
      expect((await change((await create([few(), regular()])).id, [regular()])).code).toBe(
        'event.not_published',
      );
    });

    it('are changed by nobody else', async () => {
      const id = await onSale([few(), regular()]);
      const stranger = await createOrganizer(t, 'batch-stranger');
      expect(
        (await change(id, [few(), regular({ priceMinor: 900_000 })], { by: stranger })).http,
      ).toBe(404);
      const buyer = await signInWithCode(t);
      expect(
        (
          await buyer.request('PUT', `/v1/events/${id}/batches`, {
            body: { ticketType: 'Floor', batches: [few(), regular()] },
          })
        ).statusCode,
      ).toBe(403);
    });

    it('are sold as they were or as they are now, and never half of each, while buyers come in', async () => {
      for (let round = 0; round < 5; round++) {
        const id = await onSale([few({ quantity: 20 }), regular()], { salesOpenAt: inHours(24) });
        const [changed, ...sales] = await Promise.all([
          change(id, [
            few({ quantity: 10, priceMinor: 150_000 }),
            regular({ priceMinor: 900_000 }),
          ]),
          ...Array.from({ length: 30 }, () => atTheDoor(id, 1)),
        ]);
        expect([200, 409]).toContain(changed.http);
        const [first, last] = changed.http === 200 ? [150_000, 900_000] : [199_900, 279_900];
        const sold = sales.filter(({ http }) => http === 201).map(({ totalMinor }) => totalMinor);
        expect(
          sales.filter(({ http }) => http !== 201).every(({ code }) => code === 'busy.retry'),
        ).toBe(true);
        expect(sold.filter((price) => price !== first && price !== last)).toEqual([]);
        expect(
          await ownerQuery(
            'select 1 from hold_batches part join ticket_batches batch on batch.id = part.batch_id where part.event_id = $1 and part.price_minor <> batch.price_minor',
            [id],
          ),
        ).toEqual([]);
      }
    });
  });

  it('never sell more of a new batch than it has when buyers empty the open one while it is put in the place of another', async () => {
    const counts: number[] = [];
    for (let round = 0; round < 8; round++) {
      const batches = (second: Partial<BatchBody>) => [
        { name: 'First', priceMinor: 100_000, quantity: 12 },
        { name: 'Second', priceMinor: 199_900, quantity: 20, ...second },
        regular(),
      ];
      const id = await onSale(batches({}));
      await atTheDoor(id, 6);
      const change = () =>
        organizer.api('PUT', `/v1/events/${id}/batches`, {
          ticketType: 'Floor',
          batches: batches({ priceMinor: 150_000, quantity: 9 }),
        });
      let selling: ReturnType<typeof atTheDoor>[] = [];
      const sell = () => {
        selling = Array.from({ length: 40 }, () => atTheDoor(id, 1));
      };
      if (round % 2 === 0) {
        sell();
      }
      // Every other time they come when the old batch is taken away, and the new one is not there yet
      const changed = await (round % 2 === 0
        ? change()
        : onceAnswered(['delete from', 'ticket_batches'], sell, change));
      const sales = await Promise.all(selling);
      counts.push(changed.statusCode);
      const [price, most] = changed.statusCode === 200 ? [150_000, 9] : [199_900, 20];
      const sold = Map.groupBy(sales, ({ http, code, totalMinor }) =>
        http === 201 ? totalMinor : code,
      );
      const [atFirst = 0, atSecond = 0, atLast = 0, again = 0] = [
        100_000,
        price,
        279_900,
        'busy.retry',
      ].map((what) => sold.get(what)?.length);
      expect(atFirst + atSecond + atLast + again).toBe(40);
      expect([atFirst <= 6, atSecond <= most]).toEqual([true, true]);
      expect(
        await ownerQuery('select sum(held)::int as held from batch_buckets where event_id = $1', [
          id,
        ]),
      ).toEqual([{ held: 6 + atFirst + atSecond }]);
    }
    expect(counts.filter((status) => status !== 200 && status !== 409)).toEqual([]);
    // It was in time at least once, or this has seen no race
    expect(counts).toContain(200);
  });

  it('show their organizer what each has sold, also what was refunded', async () => {
    const id = await onSale([{ name: 'Early bird', priceMinor: 199_900, quantity: 5 }, regular()]);
    const figures = async () =>
      (await organizer.api('GET', `/v1/events/${id}/sales`)).json<Json<ShowSales>>();
    const { id: held } = await atTheDoor(id, 3);
    expect((await figures()).batches).toMatchObject([
      {
        name: 'Early bird',
        ticketType: 'Floor',
        currency: 'INR',
        sold: 0,
        held: 3,
        soldOut: false,
        mayChange: 'quantity_and_end',
      },
      { name: 'Regular', sold: 0, held: 0, mayChange: 'all' },
    ]);
    expect((await figures()).sections[0]?.priceMinor).toBe(199_900);
    const booking = (await organizer.api('POST', `/v1/holds/${held}/confirm`)).json<{
      id: string;
    }>();
    await t.app
      .get(TenantDb)
      .withTenant(organizer.orgId, (tx) =>
        t.app.get(BookingsService).cancelBooking(tx, booking.id),
      );
    await atTheDoor(id, 2);
    await atTheDoor(id, 7);
    expect((await figures()).batches).toMatchObject([
      { sold: 3, held: 2, soldOut: true },
      { sold: 0, held: 7, mayChange: 'nothing' },
    ]);
    expect((await figures()).sections[0]?.priceMinor).toBe(279_900);
    t.clock.advance(HOUR);
    expect((await figures()).batches).toMatchObject([
      { sold: 3, held: 0 },
      { sold: 0, held: 0, mayChange: 'nothing' },
    ]);
  });

  it('are copied to every date of a series, as far from the start as on the first', async () => {
    const [startsAt, week] = [inHours(240), 7 * 24];
    const first = await create([early({ quantity: 50 }), regular({ opensAt: inHours(48) })], {
      startsAt,
      moreDates: [{ startsAt: new Date(Date.parse(startsAt) + week * HOUR * 1000).toISOString() }],
    });
    const batchesOfAll = async () =>
      (
        await ownerQuery<{
          opens: number | null;
          ends: number | null;
          price: string;
          quantity: number | null;
        }>(
          `select extract(epoch from event.starts_at - batch.opens_at)::int as opens, extract(epoch from event.starts_at - batch.ends_at)::int as ends, batch.price_minor as price, batch.quantity
         from ticket_batches batch join events event on event.id = batch.event_id where event.series_id = $1 order by event.starts_at, batch.position`,
          [first.id],
        )
      ).map(({ opens, ends, price, quantity }) => [opens, ends, Number(price), quantity]);
    const each = [
      [null, 216 * HOUR, 199_900, 50],
      [192 * HOUR, null, 279_900, null],
    ];
    expect(await batchesOfAll()).toEqual([...each, ...each]);

    // All of them an hour earlier, with an early bird that ends a day earlier
    const earlier = new Date(Date.parse(startsAt) - HOUR * 1000).toISOString();
    const changed = await organizer.api(
      'PUT',
      `/v1/events/${first.id}?dates=coming`,
      bodyOf(
        [
          early({
            quantity: 60,
            endsAt: new Date(Date.parse(earlier) - 220 * HOUR * 1000).toISOString(),
          }),
          regular(),
        ],
        { startsAt: earlier },
      ),
    );
    expect(changed.statusCode).toBe(200);
    const now = [
      [null, 220 * HOUR, 199_900, 60],
      [null, null, 279_900, null],
    ];
    expect(await batchesOfAll()).toEqual([...now, ...now]);

    // Each date counts its own
    expect(
      (await organizer.api('POST', `/v1/events/${first.id}/publish?dates=coming`)).statusCode,
    ).toBe(200);
    expect(
      await ownerQuery(
        'select sum(capacity)::int as tickets from batch_buckets where event_id in (select id from events where series_id = $1) group by event_id',
        [first.id],
      ),
    ).toEqual([{ tickets: 60 }, { tickets: 60 }]);

    // One more, so soon that its early bird is over: it is a draft, and its organizer hears of that when it goes on sale
    const soon = await organizer.api('POST', `/v1/events/${first.id}/dates`, {
      dates: [{ startsAt: inHours(100) }],
    });
    expect(soon.json()).toMatchObject({ added: [{ id: expect.any(String) }] });
    const [added] = soon.json<{ added: { id: string }[] }>().added;
    expect((await organizer.api('POST', `/v1/events/${added!.id}/publish`)).json()).toMatchObject({
      code: 'batch.ends_before_sales',
    });
  });
});
