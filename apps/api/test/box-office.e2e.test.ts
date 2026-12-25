import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  EventAvailability,
  EventCancellation,
  Json,
  OrderList,
  OrderView,
  PaidBy,
  TillView,
} from '@kataar/shared';
import { type CheckoutDriver, openTestStore, type TestStore } from '@test/checkout-driver.js';
import { type PublishedEvent, publishedEvent, standingClub } from '@test/fixtures.js';
import {
  createOrganizer,
  inviteMember,
  type Organizer,
  ownerQuery,
  signInWithCode,
  type TestApp,
  uniqueEmail,
} from '@test/support.js';

const DAY_SECONDS = 24 * 60 * 60;

describe('selling at the box office (e2e)', () => {
  let testStore: TestStore;
  let t: TestApp;
  let organizer: Organizer;
  let driver: CheckoutDriver;

  beforeAll(async () => {
    testStore = await openTestStore('box-office');
    ({ t, organizer, driver } = testStore);
  });
  afterAll(() => testStore.close());

  const club = (seller = organizer) => publishedEvent(seller.api, standingClub(100));
  const read = async <T>(path: string, seller = organizer) =>
    (await seller.api('GET', path)).json<Json<T>>();
  const hold = async (show: PublishedEvent, quantity = 1, seller = organizer) => {
    const res = await seller.api('POST', `/v1/events/${show.event.id}/holds`, {
      generalAdmission: [{ sectionId: show.venue.sections[0]!.id, quantity }],
    });
    expect(res.statusCode).toBe(201);
    return res.json<{ id: string; totalMinor: number }>();
  };
  const sell = async (
    show: PublishedEvent,
    body?: Record<string, unknown>,
    quantity = 1,
    seller = organizer,
  ) => {
    const { id, totalMinor } = await hold(show, quantity, seller);
    const res = await seller.api('POST', `/v1/holds/${id}/confirm`, body);
    expect(res.statusCode).toBe(200);
    return { id, held: totalMinor, sold: res.json<{ id: string; totalMinor: number }>() };
  };
  const cancel = (orderId: string, seller = organizer) =>
    seller.api('POST', `/v1/orders/${orderId}/cancel`);
  const left = async (show: PublishedEvent) =>
    (await read<EventAvailability>(`/v1/events/${show.event.id}/availability`)).sections.map(
      ({ available }) => available,
    );
  const till = (query = '', seller = organizer) =>
    read<TillView>(`/v1/reports/till${query}`, seller);

  it('writes down how it was paid and by whom, and shows both in the order', async () => {
    const show = await club();
    const { id, held } = await sell(
      show,
      { paidBy: 'upi', buyerName: ' Asha Rao ', buyerEmail: 'Asha@example.test' },
      2,
    );
    const order = await read<OrderView>(`/v1/orders/${id}`);
    expect(order).toMatchObject({
      status: 'sold',
      tickets: 2,
      totalMinor: held,
      boxOffice: { paidBy: 'upi' },
      buyer: { name: 'Asha Rao', email: 'Asha@example.test' },
      payment: null,
    });
    expect(
      (await read<OrderList>('/v1/orders?q=asha@example')).orders.map((found) => found.id),
    ).toEqual([id]);
    // As programs did it before there was anything to say
    const plain = await sell(show);
    expect(await read<OrderView>(`/v1/orders/${plain.id}`)).toMatchObject({
      boxOffice: { paidBy: null },
      buyer: null,
      totalMinor: plain.held,
    });
  });

  it('gives tickets away for nothing', async () => {
    const show = await club();
    const { id, held, sold } = await sell(show, { paidBy: 'free' }, 3);
    expect(held).toBeGreaterThan(0);
    expect(sold.totalMinor).toBe(0);
    const order = await read<OrderView>(`/v1/orders/${id}`);
    expect(order).toMatchObject({ totalMinor: 0, tickets: 3 });
    expect(order.lines.map(({ priceMinor }) => priceMinor)).toEqual([0, 0, 0]);
    // What was paid stands on the ticket, so nobody who adds them up later has to know how they were sold
    expect(
      await ownerQuery('select price_minor from tickets where booking_id = $1', [sold.id]),
    ).toEqual(Array(3).fill({ price_minor: '0' }));
  });

  describe('tickets in batches', () => {
    const EARLY = 50_000;
    const REGULAR = 99_900;
    /** Two for the lower price. */
    const inBatches = () =>
      publishedEvent(organizer.api, standingClub(100), { startsAt: inDays(20) }, REGULAR, [
        { name: 'Early bird', priceMinor: EARLY, quantity: 2 },
      ]);
    const inDays = (days: number) =>
      new Date(t.clock.now().getTime() + days * DAY_SECONDS * 1000).toISOString();
    const counted = (show: PublishedEvent) =>
      ownerQuery('select held, sold from batch_buckets where event_id = $1', [show.event.id]);
    const ask = async (
      show: PublishedEvent,
      expectedTotalMinor: number,
      key: string,
      quantity = 2,
    ) => {
      const answer = await organizer.api(
        'POST',
        `/v1/events/${show.event.id}/holds`,
        {
          generalAdmission: [{ sectionId: show.venue.sections[0]!.id, quantity }],
          expectedTotalMinor,
        },
        { 'idempotency-key': key },
      );
      return {
        http: answer.statusCode,
        ...answer.json<{ id: string; totalMinor: number; code?: string; details?: object }>(),
      };
    };

    it('cost the same for whoever asks: the page, the order, its tickets, the till, and the same question asked again', async () => {
      const show = await inBatches();
      const held = await ask(show, 2 * EARLY, 'one try');
      expect(held).toMatchObject({ http: 201, totalMinor: 2 * EARLY });
      const confirm = async () =>
        (await organizer.api('POST', `/v1/holds/${held.id}/confirm`, { paidBy: 'cash' })).json<{
          id: string;
          totalMinor: number;
        }>();
      const sold = await confirm();
      expect(sold.totalMinor).toBe(2 * EARLY);

      // Now the next batch sells. An answer that was lost is still the one it was
      expect(await ask(show, 2 * EARLY, 'one try')).toMatchObject({
        http: 201,
        id: held.id,
        totalMinor: 2 * EARLY,
      });
      expect(await confirm()).toEqual(sold);
      expect(await ask(show, 2 * EARLY, 'another try')).toMatchObject({
        http: 409,
        code: 'hold.price_changed',
        details: { totalMinor: 2 * REGULAR, over: [{ name: 'Early bird', because: 'sold_out' }] },
      });
      const order = await read<OrderView>(`/v1/orders/${held.id}`);
      expect(order).toMatchObject({
        totalMinor: 2 * EARLY,
        lines: [{ priceMinor: EARLY }, { priceMinor: EARLY }],
      });
      expect((await till(`?eventId=${show.event.id}`)).ways).toMatchObject([
        { paidBy: 'cash', tickets: 2, soldMinor: 2 * EARLY, returnedMinor: 0 },
      ]);
    });

    it('go back on sale at the price of now when a sale is taken back, and their batch does not count them again', async () => {
      const show = await inBatches();
      const { id, sold } = await sell(show, { paidBy: 'upi' }, 2);
      expect(await counted(show)).toEqual([{ held: 0, sold: 2 }]);
      expect(
        (await Promise.all([cancel(id), cancel(id)])).map(({ statusCode }) => statusCode),
      ).toEqual([204, 204]);
      expect(await left(show)).toEqual([100]);
      expect(await counted(show)).toEqual([{ held: 0, sold: 2 }]);
      expect(
        await ownerQuery('select metadata from audit_events where action = $1 and target_id = $2', [
          'booking.taken_back',
          sold.id,
        ]),
      ).toMatchObject([{ metadata: { amountMinor: 2 * EARLY } }]);
      expect((await till(`?eventId=${show.event.id}`)).ways).toMatchObject([
        { paidBy: 'upi', soldMinor: 2 * EARLY, returnedMinor: 2 * EARLY },
      ]);
      expect((await hold(show)).totalMinor).toBe(REGULAR);
    });
  });

  it.each([
    [{ paidBy: 'cheque' }],
    [{ buyerEmail: 'asha' }],
    [{ buyerEmail: `${'a'.repeat(250)}@example.test` }],
    [{ buyerName: 'a'.repeat(101) }],
    [{ totalMinor: 1 }],
  ])('refuses %o, and keeps the places held', async (body) => {
    const { id } = await hold(await club());
    expect((await organizer.api('POST', `/v1/holds/${id}/confirm`, body)).statusCode).toBe(400);
    expect(
      (
        await organizer.api('POST', `/v1/holds/${id}/confirm`, {
          paidBy: null,
          buyerName: '',
          buyerEmail: null,
        })
      ).statusCode,
    ).toBe(200);
  });

  it('sells a hold once, however often it is asked, and answers each time with the order as it was made', async () => {
    const show = await club();
    const { id, totalMinor } = await hold(show, 2);
    const confirm = (paidBy: PaidBy, buyerEmail: string | null = null) =>
      organizer.api('POST', `/v1/holds/${id}/confirm`, { paidBy, buyerEmail });
    const answers = await Promise.all(
      (['cash', 'upi', 'cash', 'free'] as const).map((paidBy) => confirm(paidBy)),
    );
    expect(answers.map(({ statusCode }) => statusCode)).toEqual([200, 200, 200, 200]);
    const [first, ...others] = answers.map((answer) =>
      answer.json<{ paidBy: PaidBy; totalMinor: number }>(),
    );
    expect(others).toEqual([first, first, first]);
    // As after an answer that was lost, by somebody who has thought better of it meanwhile
    const other = first!.paidBy === 'upi' ? 'cash' : 'upi';
    expect((await confirm(other, 'asha@example.test')).json()).toEqual(first);
    expect(await left(show)).toEqual([98]);
    expect((await till(`?eventId=${show.event.id}`)).ways).toEqual([
      {
        paidBy: first!.paidBy,
        currency: 'INR',
        orders: 1,
        tickets: 2,
        soldMinor: first!.paidBy === 'free' ? 0 : totalMinor,
        returnedMinor: 0,
      },
    ]);
    expect((await read<OrderView>(`/v1/orders/${id}`)).buyer).toBeNull();
    // What was taken back, or paid through Kataar, is no sale of theirs
    await cancel(id);
    expect((await confirm('cash')).json()).toMatchObject({
      statusCode: 409,
      code: 'hold.not_active',
    });
    const { hold: paid } = await driver.soldCheckout();
    expect(
      (await organizer.api('POST', `/v1/holds/${paid.id}/confirm`, { paidBy: 'cash' })).json(),
    ).toMatchObject({ statusCode: 409, code: 'hold.not_active' });
  });

  describe('cancelling', () => {
    it('puts the places on sale again, once, and says who did it', async () => {
      const show = await club();
      const { id, sold } = await sell(show, { paidBy: 'cash' }, 2);
      expect(await left(show)).toEqual([98]);
      const answers = await Promise.all([cancel(id), cancel(id), cancel(id)]);
      expect(answers.map(({ statusCode }) => statusCode)).toEqual([204, 204, 204]);
      expect(await left(show)).toEqual([100]);
      expect(await read<OrderView>(`/v1/orders/${id}`)).toMatchObject({
        status: 'cancelled',
        lines: [{ cancelled: true }, { cancelled: true }],
      });
      // The money goes back by hand, so this says how much and how
      expect(
        await ownerQuery(
          'select actor_type, metadata from audit_events where action = $1 and target_id = $2',
          ['booking.taken_back', sold.id],
        ),
      ).toEqual([
        {
          actor_type: 'api_key',
          metadata: { amountMinor: sold.totalMinor, currency: 'INR', paidBy: 'cash' },
        },
      ]);
    });

    it('frees the very seats that were sold', async () => {
      const theatre = await driver.theatre();
      const before = await driver.availableIn(theatre.event.id);
      const held = await driver.heldSeats(theatre);
      await organizer.api('POST', `/v1/holds/${held.id}/confirm`, { paidBy: 'card' });
      expect(await driver.availableIn(theatre.event.id)).toBe(before! - 2);
      expect((await cancel(held.id)).statusCode).toBe(204);
      expect(
        (
          await organizer.api('POST', `/v1/events/${theatre.event.id}/holds`, {
            seatIds: held.seatIds,
          })
        ).statusCode,
      ).toBe(201);
    });

    it('is not for what was paid through Kataar, and not for a hold that nobody bought', async () => {
      const { hold: paid } = await driver.soldCheckout();
      const refused = await cancel(paid.id);
      expect([refused.statusCode, refused.json<{ code: string }>().code]).toEqual([
        409,
        'order.paid_through_kataar',
      ]);
      expect(await read<OrderView>(`/v1/orders/${paid.id}`)).toMatchObject({
        status: 'sold',
        boxOffice: null,
      });
      expect((await cancel((await hold(await club())).id)).statusCode).toBe(404);
    });

    it('lets whoever sells correct a sale at the door, and only those who refund take a free ticket from an account', async () => {
      const free = await publishedEvent(organizer.api, standingClub(100), {}, 0);
      const [seller, support, gate] = [
        await inviteMember(t, organizer, 'event_manager'),
        await inviteMember(t, organizer, 'support'),
        await inviteMember(t, organizer, 'gate_staff'),
      ];
      const { id: atTheDoor } = await sell(free, { paidBy: 'free' });
      const buyer = await signInWithCode(t);
      const path = `/v1/store/${organizer.slug}`;
      const held = (
        await buyer.request('POST', `${path}/events/${free.event.id}/holds`, {
          body: { generalAdmission: [{ sectionId: free.venue.sections[0]!.id, quantity: 1 }] },
        })
      ).json<{ id: string }>();
      expect(
        (await buyer.request('POST', `${path}/holds/${held.id}/claim`)).statusCode,
      ).toBeLessThan(300);
      const by = async (who: typeof seller, orderId: string) =>
        (await who.request('POST', `/v1/orders/${orderId}/cancel`)).statusCode;
      expect([
        await by(gate, atTheDoor),
        await by(support, atTheDoor),
        await by(seller, atTheDoor),
      ]).toEqual([403, 403, 204]);
      expect([
        await by(gate, held.id),
        await by(seller, held.id),
        await by(support, held.id),
      ]).toEqual([403, 403, 204]);
    });
  });

  describe('the till', () => {
    it('counts each way to pay on its day in India, and money given back on the day it was given', async () => {
      const seller = await createOrganizer(t, 'till');
      const show = await club(seller);
      const other = await club(seller);
      // 11 pm in India, so that an hour later it is tomorrow there, and still today in London
      const evening = Date.parse(
        `${new Date(t.clock.now().getTime() + DAY_SECONDS * 1000).toISOString().slice(0, 10)}T17:30:00Z`,
      );
      t.clock.advance((evening - t.clock.now().getTime()) / 1000);
      const today = t.clock.now().toISOString().slice(0, 10);
      const cash = await sell(show, { paidBy: 'cash' }, 2, seller);
      const wrong = await sell(show, { paidBy: 'cash' }, 1, seller);
      await sell(other, { paidBy: 'upi' }, 1, seller);
      await sell(show, { paidBy: 'free' }, 4, seller);
      await sell(show, undefined, 1, seller);
      await cancel(wrong.id, seller);
      const one = wrong.held;
      const way = (
        paidBy: string | null,
        orders: number,
        tickets: number,
        soldMinor: number,
        returnedMinor = 0,
      ) => ({ paidBy, currency: 'INR', orders, tickets, soldMinor, returnedMinor });
      expect(await till('', seller)).toEqual({
        day: today,
        ways: [
          way('cash', 2, 3, 3 * one, one),
          way('upi', 1, 1, one),
          way('free', 1, 4, 0),
          way(null, 1, 1, one),
        ],
      });
      expect((await till(`?eventId=${other.event.id}`, seller)).ways).toEqual([
        way('upi', 1, 1, one),
      ]);

      t.clock.advance(60 * 60);
      const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + DAY_SECONDS * 1000)
        .toISOString()
        .slice(0, 10);
      expect(await till('', seller)).toEqual({ day: tomorrow, ways: [] });
      await cancel(cash.id, seller);
      expect(await till('', seller)).toEqual({
        day: tomorrow,
        ways: [way('cash', 0, 0, 0, 2 * one)],
      });
      expect((await till(`?day=${today}`, seller)).ways[0]).toEqual(
        way('cash', 2, 3, 3 * one, one),
      );
    });

    it('is not emptied by calling the event off, and knows nothing of what Kataar was paid', async () => {
      const seller = await createOrganizer(t, 'till-off');
      const show = await club(seller);
      const { held } = await sell(
        show,
        { paidBy: 'cash', buyerEmail: 'asha@example.test' },
        1,
        seller,
      );
      await sell(show, { paidBy: 'cash', buyerEmail: 'ASHA@example.test' }, 1, seller);
      await sell(show, { paidBy: 'cash' }, 1, seller);
      // One address, two orders: one person to write to
      expect(
        await read<EventCancellation>(`/v1/events/${show.event.id}/cancellation`, seller),
      ).toMatchObject({ people: 1 });
      t.clock.advance(60);
      expect(
        (await seller.owner.request('POST', `/v1/events/${show.event.id}/cancel`)).statusCode,
      ).toBe(202);
      await expect
        .poll(
          async () =>
            (await read<OrderList>(`/v1/orders?eventId=${show.event.id}&status=cancelled`, seller))
              .orders.length,
          { timeout: 15_000 },
        )
        .toBe(3);
      expect((await till('', seller)).ways).toMatchObject([
        { paidBy: 'cash', soldMinor: 3 * held, returnedMinor: 0 },
      ]);
      expect((await till(`?eventId=${(await driver.soldCheckout()).event.event.id}`)).ways).toEqual(
        [],
      );
    });

    it('still knows what was given back at the door before the event was called off', async () => {
      const seller = await createOrganizer(t, 'till-before');
      const show = await club(seller);
      const [wrong] = [
        await sell(show, { paidBy: 'cash' }, 1, seller),
        await sell(show, { paidBy: 'cash' }, 1, seller),
      ];
      await cancel(wrong.id, seller);
      t.clock.advance(60);
      expect(
        (await seller.owner.request('POST', `/v1/events/${show.event.id}/cancel`)).statusCode,
      ).toBe(202);
      await expect
        .poll(
          async () =>
            (await read<OrderList>(`/v1/orders?eventId=${show.event.id}&status=cancelled`, seller))
              .orders.length,
          { timeout: 15_000 },
        )
        .toBe(2);
      expect((await till('', seller)).ways).toMatchObject([
        { paidBy: 'cash', orders: 2, soldMinor: 2 * wrong.held, returnedMinor: wrong.held },
      ]);
    });

    it('counts what somebody with an account paid at the door, and not what they took online for nothing', async () => {
      const seller = await createOrganizer(t, 'till-account');
      const path = `/v1/store/${seller.slug}`;
      const [free, priced] = [
        await publishedEvent(seller.api, standingClub(100), {}, 0),
        await club(seller),
      ];
      const buyer = await signInWithCode(t);
      const holdOnline = async ({ event, venue }: PublishedEvent) =>
        (
          await buyer.request('POST', `${path}/events/${event.id}/holds`, {
            body: { generalAdmission: [{ sectionId: venue.sections[0]!.id, quantity: 1 }] },
          })
        ).json<{ id: string; totalMinor: number }>();
      expect(
        (await buyer.request('POST', `${path}/holds/${(await holdOnline(free)).id}/claim`))
          .statusCode,
      ).toBeLessThan(300);
      expect((await till('', seller)).ways).toEqual([]);
      const own = await holdOnline(priced);
      expect(
        (await seller.api('POST', `/v1/holds/${own.id}/confirm`, { paidBy: 'cash' })).statusCode,
      ).toBe(200);
      expect((await till('', seller)).ways).toEqual([
        {
          paidBy: 'cash',
          currency: 'INR',
          orders: 1,
          tickets: 1,
          soldMinor: own.totalMinor,
          returnedMinor: 0,
        },
      ]);
    });

    it('is for those who may see orders', async () => {
      const as = async (role: 'gate_staff' | 'finance') =>
        (await (await inviteMember(t, organizer, role)).request('GET', '/v1/reports/till'))
          .statusCode;
      expect([await as('gate_staff'), await as('finance')]).toEqual([403, 200]);
    });

    it('wants a real day', async () => {
      const day = async (day: string) =>
        (await organizer.api('GET', `/v1/reports/till?day=${day}`)).statusCode;
      expect([await day('yesterday'), await day('2027-02-31'), await day('2027-02-28')]).toEqual([
        400, 422, 200,
      ]);
    });
  });

  it("is nobody else's business", async () => {
    const show = await club();
    const { id } = await sell(show, { paidBy: 'cash' });
    const stranger = await createOrganizer(t, 'stranger');
    expect((await cancel(id, stranger)).statusCode).toBe(404);
    expect(
      (await stranger.api('POST', `/v1/holds/${(await hold(show)).id}/confirm`, { paidBy: 'cash' }))
        .statusCode,
    ).toBe(404);
    expect((await till(`?eventId=${show.event.id}`, stranger)).ways).toEqual([]);
    const buyer = await signInWithCode(t, uniqueEmail('box-office-buyer'));
    expect(
      (await buyer.request('POST', `/v1/orders/${id}/cancel`)).statusCode,
    ).toBeGreaterThanOrEqual(400);
    expect(await read<OrderView>(`/v1/orders/${id}`)).toMatchObject({ status: 'sold' });
  });
});
