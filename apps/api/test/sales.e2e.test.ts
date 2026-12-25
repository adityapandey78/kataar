import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  AuditLog,
  Json,
  MoneyView,
  MyTickets,
  OrderList,
  OrderView,
  Receipt,
  SalesReport,
  ShowDates,
  ShowList,
  ShowNames,
  ShowSales,
} from '@kataar/shared';
import {
  type Checkout,
  type CheckoutDriver,
  eventually,
  HOLD_TTL_SECONDS,
  openTestStore,
  orderRefOf,
  type TestStore,
} from '@test/checkout-driver.js';
import {
  eventFor,
  publishedEvent,
  type PublishedEvent,
  smallTheatre,
  standingClub,
  type VenueResponse,
} from '@test/fixtures.js';
import {
  type Client,
  createOrganizer,
  inviteMember,
  type Organizer,
  ownerQuery,
  seedOrganizations,
  signUp,
  type TestApp,
  uniqueEmail,
} from '@test/support.js';

const HOUR = 3600;
const daysFromNow = (t: TestApp, days: number) =>
  new Date(t.clock.now().getTime() + days * 24 * HOUR * 1000).toISOString();

const read = async <T>(who: Client | Organizer, url: string): Promise<Json<T>> => {
  const res = 'api' in who ? await who.api('GET', url) : await who.request('GET', url);
  if (res.statusCode !== 200) {
    throw new Error(`${url} answered ${res.statusCode}: ${res.body}`);
  }
  return res.json();
};

const adds = ({
  salesMinor,
  refundedMinor,
  feeMinor,
  gstMinor,
  yoursMinor,
}: Receipt | Json<Receipt>) => salesMinor - refundedMinor - feeMinor - gstMinor === yoursMinor;
const names = (list: Json<ShowList>) => list.shows.map(({ name }) => name);

/** Moves an order, and what the ledger says of it, to another moment. */
const happenedAt = async (holdId: string, sold: string, refunded?: string) => {
  await ownerQuery('update bookings set created_at = $2 where hold_id = $1', [holdId, sold]);
  await ownerQuery(
    "update journal_entries set created_at = $2 where kind = 'sale' and reference_id in (select id from checkouts where hold_id = $1)",
    [holdId, sold],
  );
  if (refunded) {
    await ownerQuery(
      'update journal_entries set created_at = $2 where reference_id in (select r.id from refunds r join checkouts c on c.id = r.checkout_id where c.hold_id = $1)',
      [holdId, refunded],
    );
  }
};

describe('what an organizer and a buyer read (e2e)', () => {
  let t: TestApp;
  let driver: CheckoutDriver;
  let organizer: Organizer;
  let testStore: TestStore;

  beforeAll(async () => {
    testStore = await openTestStore('sales');
    ({ t, driver, organizer } = testStore);
  });
  afterAll(() => testStore.close());

  /** Two seats and `standing` places, held by the buyer in this organizer's store. */
  const hold = async (
    buyer: Client,
    onSale: PublishedEvent,
    { standing = 0, seller = organizer } = {},
  ) => {
    const [stalls, floor] = onSale.venue.sections;
    const { seats } = await read<{ seats: { seatId: string; available: boolean }[] }>(
      seller,
      `/v1/events/${onSale.event.id}/seats?sectionId=${stalls!.id}`,
    );
    const res = await buyer.request(
      'POST',
      `/v1/store/${seller.slug}/events/${onSale.event.id}/holds`,
      {
        body: {
          seatIds: seats
            .filter((seat) => seat.available)
            .slice(0, 2)
            .map((seat) => seat.seatId),
          generalAdmission: standing > 0 ? [{ sectionId: floor!.id, quantity: standing }] : [],
        },
      },
    );
    if (res.statusCode !== 201) {
      throw new Error(`Hold refused: ${res.body}`);
    }
    return res.json<{ id: string }>().id;
  };
  const open = async (buyer: Client, holdId: string, seller = organizer) =>
    (
      await buyer.request('POST', `/v1/store/${seller.slug}/holds/${holdId}/checkout`, {
        body: { provider: 'razorpay' },
      })
    ).json<Checkout>();
  const buy = async (
    buyer: Client,
    onSale: PublishedEvent,
    options: { standing?: number; seller?: Organizer } = {},
  ) => {
    const holdId = await hold(buyer, onSale, options);
    const checkout = await open(buyer, holdId, options.seller);
    await driver.deliver(driver.buyerPays(checkout));
    return { holdId, checkout };
  };

  describe('shows', () => {
    it('counts sold, held and free places, and forgets a hold once it has run out', async () => {
      const onSale = await driver.theatre();
      const [first, second] = [
        await signUp(t, uniqueEmail('first'), 'First'),
        await signUp(t, uniqueEmail('second'), 'Second'),
      ];
      await buy(first, onSale, { standing: 3 });
      await hold(second, onSale, { standing: 1 });

      const during = await read<ShowSales>(organizer, `/v1/events/${onSale.event.id}/sales`);
      expect(during.show).toMatchObject({
        capacity: 310,
        sold: 5,
        held: 3,
        available: 302,
        soldLastHour: 5,
        sales: { grossMinor: 2 * 250_000 + 3 * 99_900, currency: 'INR' },
      });
      expect(
        during.sections.map(({ name, sold, held, available }) => [name, sold, held, available]),
      ).toEqual([
        ['Stalls', 2, 2, 6],
        ['Floor', 3, 1, 296],
      ]);
      const listed = (await read<ShowList>(organizer, '/v1/events?limit=100')).shows.find(
        ({ id }) => id === onSale.event.id,
      );
      expect(listed).toEqual(during.show);

      t.clock.advance(HOLD_TTL_SECONDS + 1);
      const after = await read<ShowSales>(organizer, `/v1/events/${onSale.event.id}/sales`);
      expect(after.show).toMatchObject({ sold: 5, held: 0, available: 305 });
      expect(after.sections.map(({ held }) => held)).toEqual([0, 0]);
      t.clock.advance(HOUR);
      expect(
        (await read<ShowSales>(organizer, `/v1/events/${onSale.event.id}/sales`)).show.soldLastHour,
      ).toBe(0);
    });

    it('lists what is coming, drafts, and what is over, page by page', async () => {
      const seller = await createOrganizer(t, 'lists');
      const venue = (await seller.api('POST', '/v1/venues', smallTheatre)).json<VenueResponse>();
      const draft = (
        await seller.api('POST', '/v1/events', eventFor(venue, { name: 'Draft' }))
      ).json<{ id: string }>();
      const publish = async (name: string, days: number) => {
        const event = (
          await seller.api(
            'POST',
            '/v1/events',
            eventFor(venue, { name, startsAt: daysFromNow(t, days) }),
          )
        ).json<{ id: string }>();
        await seller.api('POST', `/v1/events/${event.id}/publish`);
      };
      await publish('Third', 30);
      await publish('First', 1);
      await publish('Second', 20);
      await publish('Second too', 20);

      const page = await read<ShowList>(seller, '/v1/events?limit=2');
      expect(names(page)).toEqual(['First', 'Second']);
      const next = await read<ShowList>(seller, `/v1/events?limit=2&cursor=${page.nextCursor}`);
      expect([names(next), next.nextCursor]).toEqual([['Second too', 'Third'], null]);
      const drafts = await read<ShowList>(seller, '/v1/events?when=draft');
      expect(drafts.shows).toMatchObject([
        { id: draft.id, capacity: 310, sold: 0, available: 310 },
      ]);

      // Started, but people are still at the show
      t.clock.advance(24 * HOUR + 11 * HOUR);
      expect(names(await read<ShowList>(seller, '/v1/events'))).toContain('First');
      t.clock.advance(2 * HOUR);
      expect(names(await read<ShowList>(seller, '/v1/events'))).toEqual([
        'Second',
        'Second too',
        'Third',
      ]);
      expect(names(await read<ShowList>(seller, '/v1/events?when=over'))).toEqual(['First']);

      t.clock.advance(40 * 24 * HOUR);
      const over = await read<ShowList>(seller, '/v1/events?when=over&limit=2');
      expect(names(over)).toEqual(['Third', 'Second too']);
      expect(
        names(
          await read<ShowList>(seller, `/v1/events?when=over&limit=2&cursor=${over.nextCursor}`),
        ),
      ).toEqual(['Second', 'First']);
      await seller.api('POST', '/v1/events', eventFor(venue, { name: 'Newer draft' }));
      const newest = await read<ShowList>(seller, '/v1/events?when=draft&limit=1');
      expect(names(newest)).toEqual(['Newer draft']);
      expect(
        names(
          await read<ShowList>(seller, `/v1/events?when=draft&limit=1&cursor=${newest.nextCursor}`),
        ),
      ).toEqual(['Draft']);
    });

    it('names every published event, what is coming before what is over, and none of somebody else', async () => {
      const seller = await createOrganizer(t, 'names');
      const venue = (await seller.api('POST', '/v1/venues', smallTheatre)).json<VenueResponse>();
      await seller.api('POST', '/v1/events', eventFor(venue, { name: 'Draft' }));
      for (const [name, days] of [
        ['Long over', 1],
        ['Just over', 2],
        ['Later', 30],
        ['Soon', 10],
      ] as const) {
        const event = (
          await seller.api(
            'POST',
            '/v1/events',
            eventFor(venue, { name, startsAt: daysFromNow(t, days) }),
          )
        ).json<{ id: string }>();
        await seller.api('POST', `/v1/events/${event.id}/publish`);
      }
      t.clock.advance(4 * 24 * HOUR);
      const staff = await inviteMember(t, seller, 'gate_staff');
      const { shows } = await read<ShowNames>(staff, '/v1/events/names');
      expect(shows.map(({ name }) => name)).toEqual(['Soon', 'Later', 'Just over', 'Long over']);
      expect(Object.keys(shows[0]!).toSorted()).toEqual(['id', 'name', 'startsAt', 'timezone']);
      expect(
        await read<ShowNames>(await createOrganizer(t, 'nameless'), '/v1/events/names'),
      ).toEqual({ shows: [] });
    });

    it('keeps an event of several days with what is coming until its end, and half a day more', async () => {
      const seller = await createOrganizer(t, 'festival');
      const venue = (await seller.api('POST', '/v1/venues', smallTheatre)).json<VenueResponse>();
      const endsAt = daysFromNow(t, 4);
      const event = (
        await seller.api(
          'POST',
          '/v1/events',
          eventFor(venue, {
            name: 'Festival',
            startsAt: daysFromNow(t, 1),
            endsAt,
            doorsAt: daysFromNow(t, 1),
            salesEndAt: endsAt,
          }),
        )
      ).json<{ id: string }>();
      await seller.api('POST', `/v1/events/${event.id}/publish`);
      expect(await read<ShowSales>(seller, `/v1/events/${event.id}/sales`)).toMatchObject({
        show: { endsAt, salesEndAt: endsAt },
        doorsAt: expect.any(String),
      });

      t.clock.advance(4 * 24 * HOUR + 11 * HOUR);
      expect(names(await read<ShowList>(seller, '/v1/events'))).toEqual(['Festival']);
      t.clock.advance(2 * HOUR);
      expect(names(await read<ShowList>(seller, '/v1/events'))).toEqual([]);
      expect(names(await read<ShowList>(seller, '/v1/events?when=over'))).toEqual(['Festival']);
    });

    it('adds up what the dates of a series took, and tells gate staff nothing of it', async () => {
      const seller = await createOrganizer(t, 'every-week');
      const venue = (await seller.api('POST', '/v1/venues', smallTheatre)).json<VenueResponse>();
      const [first, second, third] = [7, 14, 21].map((days) => daysFromNow(t, days));
      const event = (
        await seller.api(
          'POST',
          '/v1/events',
          eventFor(venue, {
            name: 'Every Week',
            startsAt: first,
            moreDates: [{ startsAt: second }, { startsAt: third }],
          }),
        )
      ).json<PublishedEvent['event']>();
      await seller.api('POST', `/v1/events/${event.id}/publish?dates=coming`);
      const dates = (await read<ShowDates>(seller, `/v1/events/${event.id}/dates`)).shows;
      const buyer = await signUp(t, uniqueEmail('twice'), 'Twice');
      for (const { id } of dates.slice(1)) {
        await buy(buyer, { venue, event: { ...event, id } }, { seller });
      }
      const [row, ...others] = (await read<ShowList>(seller, '/v1/events?group=series')).shows;
      expect(others).toEqual([]);
      expect(row).toMatchObject({
        dates: 3,
        sold: 4,
        sales: { grossMinor: 4 * 250_000, currency: 'INR' },
      });
      const staff = await inviteMember(t, seller, 'gate_staff');
      for (const path of ['/v1/events?group=series', `/v1/events/${event.id}/dates`]) {
        const { shows } = await read<ShowDates>(staff, path);
        expect(shows.map(({ sales }) => sales)).toEqual(shows.map(() => null));
      }
    });

    it('shows gate staff the places but no money, orders or buyers', async () => {
      const onSale = await driver.theatre();
      await buy(await signUp(t, uniqueEmail('buyer'), 'Buyer'), onSale);
      const staff = await inviteMember(t, organizer, 'gate_staff');
      const sales = await read<ShowSales>(staff, `/v1/events/${onSale.event.id}/sales`);
      expect([sales.show.sold, sales.show.sales, sales.money]).toEqual([2, null, null]);
      expect(
        (await read<ShowList>(staff, '/v1/events')).shows.every((show) => show.sales === null),
      ).toBe(true);
      for (const url of [
        '/v1/orders',
        '/v1/money',
        '/v1/orders/019b0000-0000-7000-8000-000000000000',
      ]) {
        expect((await staff.request('GET', url)).statusCode).toBe(403);
      }
    });
  });

  describe('orders', () => {
    it('finds an order by its buyer, reference, show and state, newest first', async () => {
      const onSale = await driver.theatre();
      const email = uniqueEmail('percent_sign');
      const buyer = await signUp(t, email, 'Asha Nair');
      const first = await buy(buyer, onSale, { standing: 1 });
      const second = await buy(buyer, onSale);
      const find = async (query: string) =>
        (await read<OrderList>(organizer, `/v1/orders?${query}`)).orders.map(({ id }) => id);

      expect(await find(`eventId=${onSale.event.id}`)).toEqual([second.holdId, first.holdId]);
      expect(await find(`q=${encodeURIComponent(email.toUpperCase())}`)).toEqual([
        second.holdId,
        first.holdId,
      ]);
      expect(await find(`q=${first.holdId.slice(-8)}`)).toEqual([first.holdId]);
      // % and _ are only themselves
      expect(await find(`q=${encodeURIComponent('percent%sign')}`)).toEqual([]);
      expect(await find(`eventId=${onSale.event.id}&status=refunded`)).toEqual([]);

      const page = await read<OrderList>(
        organizer,
        `/v1/orders?eventId=${onSale.event.id}&limit=1`,
      );
      expect(page.orders).toMatchObject([
        {
          id: second.holdId,
          reference: second.holdId.slice(-8).toUpperCase(),
          status: 'sold',
          buyer: { name: 'Asha Nair', email },
          tickets: 2,
          provider: 'razorpay',
        },
      ]);
      expect(await find(`eventId=${onSale.event.id}&limit=1&cursor=${page.nextCursor}`)).toEqual([
        first.holdId,
      ]);
    });

    it('finds the orders of a period, by the moment each was placed', async () => {
      const onSale = await driver.theatre();
      const buyer = await signUp(t, uniqueEmail('period'), 'Period');
      const [before, first, last] = [
        await buy(buyer, onSale),
        await buy(buyer, onSale),
        await buy(buyer, onSale),
      ];
      // One that paid too late, and was never sold
      const late = await hold(buyer, onSale);
      const checkout = await open(buyer, late);
      t.clock.advance(HOLD_TTL_SECONDS + HOUR);
      await driver.deliver(driver.buyerPays(checkout));
      await happenedAt(before.holdId, '2026-03-31T18:29:59.999Z');
      await happenedAt(first.holdId, '2026-03-31T18:30:00Z');
      await happenedAt(last.holdId, '2026-04-02T18:29:59Z');
      await ownerQuery('update checkouts set created_at = $2 where hold_id = $1', [
        late,
        '2026-04-02T18:30:00Z',
      ]);
      const find = async (query: string) =>
        (
          await read<OrderList>(organizer, `/v1/orders?eventId=${onSale.event.id}&${query}`)
        ).orders.map(({ id }) => id);

      const [start, end] = ['2026-04-01T00:00:00%2B05:30', '2026-04-03T00:00:00%2B05:30'];
      expect(await find(`from=${start}&to=${end}`)).toEqual([last.holdId, first.holdId]);
      expect(await find(`from=${start}`)).toEqual([late, last.holdId, first.holdId]);
      expect(await find(`to=${start}`)).toEqual([before.holdId]);
      expect(await find(`from=${end}&status=refunding`)).toEqual([late]);
      expect(await find(`from=${end}&to=${start}`)).toEqual([]);
      const page = await read<OrderList>(
        organizer,
        `/v1/orders?eventId=${onSale.event.id}&from=${start}&to=${end}&limit=1`,
      );
      expect(page.orders.map(({ id }) => id)).toEqual([last.holdId]);
      expect(await find(`from=${start}&to=${end}&limit=1&cursor=${page.nextCursor}`)).toEqual([
        first.holdId,
      ]);
      expect(
        await read<OrderList>(await createOrganizer(t, 'elsewhen'), `/v1/orders?from=${start}`),
      ).toEqual({ orders: [], nextCursor: null });
    });

    it('shows what was bought, how the money divides, and a refund from asking to arriving', async () => {
      const onSale = await driver.theatre();
      const { holdId, checkout } = await buy(
        await signUp(t, uniqueEmail('refunded'), 'Refunded'),
        onSale,
        { standing: 1 },
      );
      const sold = await read<OrderView>(organizer, `/v1/orders/${holdId}`);
      expect(
        sold.lines.map(({ section, seat, priceMinor, cancelled }) => [
          section,
          seat,
          priceMinor,
          cancelled,
        ]),
      ).toEqual([
        ['Stalls', { row: 'A', number: 1 }, 250_000, false],
        ['Stalls', { row: 'A', number: 2 }, 250_000, false],
        ['Floor', null, 99_900, false],
      ]);
      // What the buyer paid on top is no part of the organizer's money
      expect([sold.totalMinor, sold.bookingFeeMinor]).toEqual([599_900, 2 * 8_850 + 3_536]);
      // 2% of 5,999.00 and 18% GST on that
      expect(sold.payment).toMatchObject({
        provider: 'razorpay',
        feeMinor: 11_998,
        gstMinor: 2_160,
        yoursMinor: 599_900 - 11_998 - 2_160,
      });

      await driver.refund(checkout.id);
      await driver.settled(checkout.id, ({ refunds }) => refunds.length === 1);
      const going = await read<OrderView>(organizer, `/v1/orders/${holdId}`);
      expect([
        going.status,
        going.lines.every(({ cancelled }) => cancelled),
        going.refunds,
      ]).toMatchObject([
        'refunding',
        true,
        [{ reason: 'organizer_request', status: 'pending', amountMinor: 621_136 }],
      ]);
      const { money, show } = await read<ShowSales>(
        organizer,
        `/v1/events/${onSale.event.id}/sales`,
      );
      expect(money).toEqual({
        currency: 'INR',
        salesMinor: 599_900,
        refundedMinor: 599_900,
        feeMinor: 0,
        gstMinor: 0,
        yoursMinor: 0,
      });
      expect([show.sold, show.available, show.sales?.grossMinor]).toEqual([0, 310, 0]);
    });

    it('says what was paid for each ticket, whatever its price is now', async () => {
      const onSale = await driver.theatre();
      const { holdId } = await buy(await signUp(t, uniqueEmail('early'), 'Early'), onSale, {
        standing: 1,
      });
      const boxOffice = await driver.heldSeats(onSale, 1);
      await organizer.api('POST', `/v1/holds/${boxOffice.id}/confirm`);
      const prices = async (id: string) =>
        (await read<OrderView>(organizer, `/v1/orders/${id}`)).lines.map(
          ({ priceMinor }) => priceMinor,
        );

      await ownerQuery(
        'update ticket_types set price_minor = price_minor + 50000 where event_id = $1',
        [onSale.event.id],
      );
      expect(await prices(holdId)).toEqual([250_000, 250_000, 99_900]);
      expect(await prices(boxOffice.id)).toEqual([250_000]);

      // As the version before this one leaves it when it sells during a deploy
      await ownerQuery(
        'update tickets set price_minor = null where booking_id = (select id from bookings where hold_id = $1)',
        [boxOffice.id],
      );
      expect(await prices(boxOffice.id)).toEqual([300_000]);
    });

    it('lists box office sales without a buyer or a booking fee, and leaves out holds that were only let go', async () => {
      const onSale = await driver.theatre();
      const boxOffice = await driver.heldSeats(onSale);
      await organizer.api('POST', `/v1/holds/${boxOffice.id}/confirm`);
      await driver.heldSeats(onSale);
      const { orders } = await read<OrderList>(organizer, `/v1/orders?eventId=${onSale.event.id}`);
      expect(orders).toMatchObject([
        {
          id: boxOffice.id,
          buyer: null,
          provider: null,
          tickets: 2,
          status: 'sold',
          bookingFeeMinor: 0,
        },
      ]);
      expect(await read<OrderView>(organizer, `/v1/orders/${boxOffice.id}`)).toMatchObject({
        checkoutId: null,
        payment: null,
        refunds: [],
      });
    });

    it('lists a payment that came too late, though nothing was sold', async () => {
      const onSale = await driver.theatre();
      const buyer = await signUp(t, uniqueEmail('late'), 'Late');
      const holdId = await hold(buyer, onSale);
      const checkout = await open(buyer, holdId);
      t.clock.advance(HOLD_TTL_SECONDS + HOUR);
      await driver.deliver(driver.buyerPays(checkout));
      await driver.settled(checkout.id, ({ refunds }) => refunds.length === 1);
      const { orders } = await read<OrderList>(organizer, `/v1/orders?eventId=${onSale.event.id}`);
      expect(orders).toMatchObject([
        {
          id: holdId,
          status: 'refunding',
          tickets: 0,
          totalMinor: 500_000,
          bookingFeeMinor: 17_700,
        },
      ]);
      expect(
        (await read<ShowSales>(organizer, `/v1/events/${onSale.event.id}/sales`)).money,
      ).toBeNull();
      const mine = await read<MyTickets>(buyer, '/v1/account/tickets');
      expect([mine.tickets, mine.refunds]).toMatchObject([
        [],
        [{ reason: 'late_payment', status: 'pending', amountMinor: 517_700 }],
      ]);
    });

    it("does not find another organization's order or show", async () => {
      const onSale = await driver.theatre();
      const { holdId } = await buy(await signUp(t, uniqueEmail('other'), 'Other'), onSale);
      const stranger = await createOrganizer(t, 'stranger');
      expect((await stranger.api('GET', `/v1/orders/${holdId}`)).statusCode).toBe(404);
      expect((await stranger.api('GET', `/v1/events/${onSale.event.id}/sales`)).statusCode).toBe(
        404,
      );
      expect(await read<OrderList>(stranger, `/v1/orders?eventId=${onSale.event.id}`)).toEqual({
        orders: [],
        nextCursor: null,
      });
      expect(await read<MoneyView>(stranger, '/v1/money')).toEqual({ totals: [], shows: [] });
    });

    it.each([
      '/v1/orders?limit=0',
      '/v1/orders?limit=101',
      '/v1/orders?cursor=nonsense',
      '/v1/orders?status=lost',
      '/v1/orders?q=a',
      '/v1/orders?refundRefused=1',
      '/v1/orders?from=2027-02-30',
      '/v1/orders?to=yesterday',
      '/v1/audit-events?from=12027-01-10T00:00:00Z',
      '/v1/events?when=never',
    ])('refuses %s', async (url) => {
      expect((await organizer.api('GET', url)).statusCode).toBe(400);
    });
  });

  it('follows a refund that arrives, one that is refused, and a payment made twice', async () => {
    const seller = await createOrganizer(t, 'refunds');
    const onSale = await publishedEvent(seller.api);
    const buyOne = async (label: string) =>
      buy(await signUp(t, uniqueEmail(label), label), onSale, { seller });
    const [arrived, refused, twice, kept] = [
      await buyOne('arrived'),
      await buyOne('refused'),
      await buyOne('twice'),
      await buyOne('kept'),
    ];
    const giveBack = ({ checkout }: typeof kept) =>
      seller.api('POST', `/v1/checkouts/${checkout.id}/refund`);
    const settled = (done: (orders: Json<OrderList>['orders']) => boolean) =>
      eventually(async () => (await read<OrderList>(seller, '/v1/orders')).orders, done);

    await giveBack(arrived);
    const pending = await eventually(
      () => testStore.fake.refundsOf(driver.paymentIdsOf(orderRefOf(arrived.checkout))[0]!)[0],
    );
    await driver.deliver(testStore.fake.razorpayRefundSettles(pending!.id));
    await giveBack(refused);
    const [lost] = await eventually(
      () => testStore.fake.refundsOf(driver.paymentIdsOf(orderRefOf(refused.checkout))[0]!),
      (found) => found.length > 0,
    );
    await driver.deliver(testStore.fake.razorpayRefundSettles(lost!.id, 'failed'));
    await driver.deliver(driver.buyerPays(twice.checkout));
    await settled(
      (orders) =>
        orders.some((order) => order.refundRefused) &&
        orders.some((order) => order.status === 'refunded'),
    );

    const find = async (query: string) =>
      (await read<OrderList>(seller, `/v1/orders?${query}`)).orders.map(({ id }) => id);
    expect(await find('status=refunded')).toEqual([arrived.holdId]);
    expect(await find('status=refunding')).toEqual([refused.holdId]);
    expect(await find('status=sold')).toEqual([kept.holdId, twice.holdId]);
    expect(await find('refundRefused=true')).toEqual([refused.holdId]);
    expect((await read<OrderView>(seller, `/v1/orders/${twice.holdId}`)).refunds).toMatchObject([
      { reason: 'duplicate_payment' },
    ]);
    const { totals } = await read<MoneyView>(seller, '/v1/money');
    // The refused refund and the second payment are still owed; the one that arrived is not
    expect(totals).toMatchObject([
      { salesMinor: 4 * 500_000, refundedMinor: 2 * 500_000, owedToBuyersMinor: 2 * 517_700 },
    ]);
    expect(totals.every(adds)).toBe(true);
  });

  it('adds up money per currency, with box office sales and what is owed to buyers beside it', async () => {
    const seller = await createOrganizer(t, 'money');
    const [paid, clubNight] = [
      await publishedEvent(seller.api),
      await publishedEvent(seller.api, standingClub(50)),
    ];
    const buyer = await signUp(t, uniqueEmail('money'), 'Money');
    await buy(buyer, paid, { seller });
    const { checkout } = await buy(await signUp(t, uniqueEmail('back'), 'Back'), paid, { seller });
    await seller.api('POST', `/v1/checkouts/${checkout.id}/refund`);
    const boxOffice = await seller.api('POST', `/v1/events/${clubNight.event.id}/holds`, {
      generalAdmission: [{ sectionId: clubNight.venue.sections[0]!.id, quantity: 2 }],
    });
    await seller.api('POST', `/v1/holds/${boxOffice.json<{ id: string }>().id}/confirm`);

    const { totals, shows } = await read<MoneyView>(seller, '/v1/money');
    expect(totals).toEqual([
      {
        currency: 'INR',
        salesMinor: 1_000_000,
        refundedMinor: 500_000,
        feeMinor: 10_000,
        gstMinor: 1_800,
        yoursMinor: 488_200,
        owedToBuyersMinor: 517_700,
        outsideMinor: 199_800,
      },
    ]);
    expect(shows.map(({ event }) => event.id)).toEqual([paid.event.id]);
    expect([...totals, ...shows].every(adds)).toBe(true);
  });

  it('never adds dollars to rupees, neither in the money nor in the report', async () => {
    const seller = await createOrganizer(t, 'two-currencies');
    const inRupees = await publishedEvent(seller.api);
    const { venue } = inRupees;
    const { ticketTypes } = eventFor(venue);
    const inDollars = ticketTypes.map((type) => ({ ...type, priceMinor: 5_000, currency: 'USD' }));
    const { id } = (
      await seller.api('POST', '/v1/events', eventFor(venue, { ticketTypes: inDollars }))
    ).json<{ id: string }>();
    const published = await seller.api('POST', `/v1/events/${id}/publish`);
    const buyer = await signUp(t, uniqueEmail('two-currencies'), 'Both');
    const rupees = await buy(buyer, inRupees, { seller });
    const dollars = await buy(buyer, { venue, event: published.json() }, { seller });
    for (const { holdId } of [rupees, dollars]) {
      await happenedAt(holdId, '2027-01-12T10:00:00Z');
    }

    const both = [
      { currency: 'INR', salesMinor: 2 * 250_000 },
      { currency: 'USD', salesMinor: 2 * 5_000 },
    ];
    const { totals, shows } = await read<MoneyView>(seller, '/v1/money');
    expect(totals).toMatchObject(both);
    expect(shows).toHaveLength(2);
    const report = await read<SalesReport>(
      seller,
      '/v1/reports/sales?from=2027-01-12&to=2027-01-12',
    );
    expect(report.totals).toMatchObject(both);
    expect(report.days.toSorted((a, b) => a.currency.localeCompare(b.currency))).toMatchObject(
      both.map((total) => ({ ...total, day: '2027-01-12' })),
    );
    expect(report.shows).toHaveLength(2);
  });

  describe('the sales report', () => {
    it('counts a sale on its day in India and a refund on the day it was given, and gives the orders as a file', async () => {
      const seller = await createOrganizer(t, 'report');
      const report = (query: string, who: Client | Organizer = seller) =>
        read<SalesReport>(who, `/v1/reports/sales?${query}`);
      const january = 'from=2027-01-01&to=2027-01-31';
      expect(await report(january)).toEqual({
        everSold: false,
        tickets: 0,
        refundedTickets: 0,
        totals: [],
        days: [],
        shows: [],
      });

      const [big, small] = [
        await publishedEvent(seller.api, smallTheatre, { name: 'Big, loud' }),
        await publishedEvent(seller.api, smallTheatre),
      ];
      const formula = await signUp(t, uniqueEmail('formula'), '=HYPERLINK("http://x")');
      const givenBack = await buy(formula, big, { standing: 1, seller });
      const kept = await buy(await signUp(t, uniqueEmail('kept'), 'Kept'), big, { seller });
      const other = await buy(await signUp(t, uniqueEmail('other'), 'Other'), small, { seller });
      expect(
        (await seller.api('POST', `/v1/checkouts/${givenBack.checkout.id}/refund`)).statusCode,
      ).toBeLessThan(300);
      // Half past one at night on the 11th in India
      await happenedAt(givenBack.holdId, '2027-01-10T20:00:00Z', '2027-02-03T10:00:00Z');
      await happenedAt(kept.holdId, '2027-01-12T10:00:00Z');
      await happenedAt(other.holdId, '2027-01-12T11:00:00Z');

      // Sold at the door: on the report, but not money Kataar took
      const door = (
        await seller.api('POST', `/v1/events/${small.event.id}/holds`, {
          seatIds: [],
          generalAdmission: [{ sectionId: small.venue.sections[1]!.id, quantity: 1 }],
        })
      ).json<{ id: string }>();
      expect((await seller.api('POST', `/v1/holds/${door.id}/confirm`)).statusCode).toBe(200);
      await ownerQuery(
        `update bookings set created_at = '2027-01-12T12:00:00Z' where hold_id = $1`,
        [door.id],
      );

      const first = await report(january);
      const [pair, three] = [2 * 250_000, 2 * 250_000 + 99_900];
      expect(first).toMatchObject({
        everSold: true,
        tickets: 8,
        refundedTickets: 3,
        totals: [
          { currency: 'INR', salesMinor: three + 2 * pair, refundedMinor: 0, outsideMinor: 99_900 },
        ],
      });
      expect(first.days).toEqual([
        { day: '2027-01-11', currency: 'INR', tickets: 3, salesMinor: three, refundedMinor: 0 },
        { day: '2027-01-12', currency: 'INR', tickets: 5, salesMinor: 2 * pair, refundedMinor: 0 },
      ]);
      expect(first.shows.map(({ event, tickets }) => [event.id, tickets])).toEqual([
        [big.event.id, 5],
        [small.event.id, 3],
      ]);

      const second = await report('from=2027-02-01&to=2027-02-28');
      expect(second).toMatchObject({
        tickets: 0,
        refundedTickets: 0,
        days: [{ day: '2027-02-03', tickets: 0, salesMinor: 0, refundedMinor: three }],
      });
      const money = await read<MoneyView>(seller, '/v1/money');
      expect(first.totals[0]!.yoursMinor + second.totals[0]!.yoursMinor).toBe(
        money.totals[0]!.yoursMinor,
      );
      expect([...first.totals, ...second.totals, ...first.shows, ...second.shows].every(adds)).toBe(
        true,
      );
      expect(await report(`${january}&eventId=${small.event.id}`)).toMatchObject({
        tickets: 3,
        shows: [{ tickets: 3 }],
      });
      expect(await report('from=2026-01-01&to=2026-01-31')).toMatchObject({
        everSold: true,
        tickets: 0,
        days: [],
      });

      const file = await seller.owner.request(
        'GET',
        `/v1/reports/orders.csv?${january}&eventId=${big.event.id}`,
      );
      expect(file.headers).toMatchObject({
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': 'attachment; filename="orders-2027-01-01-to-2027-01-31.csv"',
      });
      const [head, ...lines] = file.body.trimEnd().split('\r\n');
      expect(head).toMatch(/^\uFEFFOrder,Sold at/);
      expect(lines).toHaveLength(2);
      expect(lines[0]).toContain(',2027-01-12 15:30,sold,"Big, loud",');
      expect(lines[0]).toContain(',2,INR,5000.00,0.00,100.00,18.00,4882.00,razorpay,pay_');
      expect(lines[1]).toContain(`"'=HYPERLINK(""http://x"")"`);
      expect(lines[1]).toContain(',3,INR,5999.00,5999.00,0.00,0.00,0.00,razorpay,');
      const audit = await read<{ data: { action: string; metadata: object }[] }>(
        seller.owner,
        '/v1/audit-events?limit=5',
      );
      expect(audit.data[0]).toMatchObject({
        action: 'orders.downloaded',
        metadata: { from: '2027-01-01', to: '2027-01-31' },
      });
    });

    it('is not for gate staff or strangers, and wants real days', async () => {
      const gate = await inviteMember(t, organizer, 'gate_staff');
      const days = 'from=2027-01-01&to=2027-01-31';
      for (const path of ['sales', 'orders.csv']) {
        expect((await gate.request('GET', `/v1/reports/${path}?${days}`)).statusCode).toBe(403);
        expect(
          (await organizer.api('GET', `/v1/reports/${path}?from=2027-02-31&to=2027-03-01`)).json(),
        ).toMatchObject({ code: 'report.period_invalid' });
        expect(
          (await organizer.api('GET', `/v1/reports/${path}?from=yesterday&to=2027-03-01`))
            .statusCode,
        ).toBe(400);
      }
      const stranger = await createOrganizer(t, 'curious');
      const sold = await publishedEvent(organizer.api, smallTheatre);
      await buy(await signUp(t, uniqueEmail('watched'), 'Watched'), sold);
      const everything = `from=2026-06-01&to=2027-05-31&eventId=${sold.event.id}`;
      expect(await read<SalesReport>(stranger, `/v1/reports/sales?${everything}`)).toMatchObject({
        everSold: false,
        tickets: 0,
        shows: [],
      });
      const linesFor = async (who: Organizer) =>
        (await who.owner.request('GET', `/v1/reports/orders.csv?${everything}`)).body
          .trimEnd()
          .split('\r\n').length;
      expect([await linesFor(organizer), await linesFor(stranger)]).toEqual([2, 1]);
    });

    it('says of a sale at the box office how it was paid, and to whom, but not as if a program had typed it', async () => {
      const seller = await createOrganizer(t, 'door-file');
      const { event, venue } = await publishedEvent(seller.api, smallTheatre);
      for (const body of [
        { paidBy: 'upi', buyerName: '=1+1', buyerEmail: 'asha@example.test' },
        undefined,
      ]) {
        const { id } = (
          await seller.api('POST', `/v1/events/${event.id}/holds`, {
            generalAdmission: [{ sectionId: venue.sections[1]!.id, quantity: 1 }],
          })
        ).json<{ id: string }>();
        await seller.api('POST', `/v1/holds/${id}/confirm`, body);
      }
      const [head, ...lines] = (
        await seller.owner.request('GET', '/v1/reports/orders.csv?from=2026-06-01&to=2027-05-31')
      ).body
        .trimEnd()
        .split('\r\n');
      expect(head).toMatch(/,Payment company,Payment id,Paid at the box office$/);
      expect(lines).toHaveLength(2);
      expect(lines[0]).toMatch(/,,,1,INR,999\.00,0\.00,0\.00,0\.00,0\.00,,,$/);
      expect(lines[1]).toMatch(
        /,'=1\+1,asha@example\.test,1,INR,999\.00,0\.00,0\.00,0\.00,0\.00,,,upi$/,
      );
    });

    it('writes orders beyond the first page into the file', async () => {
      const seller = await createOrganizer(t, 'pages');
      const { event, venue } = await publishedEvent(seller.api, smallTheatre);
      const { id } = (
        await seller.api('POST', `/v1/events/${event.id}/holds`, {
          seatIds: [],
          generalAdmission: [{ sectionId: venue.sections[1]!.id, quantity: 1 }],
        })
      ).json<{ id: string }>();
      await seller.api('POST', `/v1/holds/${id}/confirm`);
      await ownerQuery(
        `with ids as materialized (select uuidv7() as hold, uuidv7() as booking from generate_series(1, 1000)),
              copies as (insert into holds select (jsonb_populate_record(holds, jsonb_build_object('id', ids.hold))).* from holds, ids where holds.id = $1)
         insert into bookings select (jsonb_populate_record(bookings, jsonb_build_object('id', ids.booking, 'hold_id', ids.hold))).* from bookings, ids where bookings.hold_id = $1`,
        [id],
      );
      const file = await seller.owner.request(
        'GET',
        '/v1/reports/orders.csv?from=2026-06-01&to=2027-05-31',
      );
      expect(file.body.trimEnd().split('\r\n')).toHaveLength(1 + 1_001);
    });
  });

  describe('the activity', () => {
    it('says who did what to what by name, page by page, without the sales unless asked', async () => {
      const seller = await createOrganizer(t, 'activity');
      const admin = await inviteMember(t, seller, 'admin');
      const onSale = await publishedEvent(seller.api, smallTheatre, { name: 'Named show' });
      const { holdId, checkout } = await buy(
        await signUp(t, uniqueEmail('named'), 'Asha'),
        onSale,
        { seller },
      );
      expect(
        (await admin.request('POST', `/v1/checkouts/${checkout.id}/refund`)).statusCode,
      ).toBeLessThan(300);

      const list = (query: string, who: Client | Organizer = admin) =>
        read<AuditLog>('owner' in who ? who.owner : who, `/v1/audit-events?${query}`);
      const [refund] = (await list('kind=refunds')).data;
      expect(refund).toMatchObject({
        action: 'booking.refunded',
        actor: { type: 'user', name: 'The admin' },
        target: { name: holdId.slice(-8).toUpperCase(), orderId: holdId },
      });
      expect((await list('kind=sales')).data).toMatchObject([
        { action: 'booking.created', target: { orderId: holdId } },
      ]);
      expect((await list('kind=events')).data[0]).toMatchObject({
        action: 'event.published',
        actor: { type: 'api_key', name: expect.any(String) },
        target: { name: 'Named show' },
      });
      expect(
        (await list('kind=team')).data.find(({ action }) => action === 'member.added'),
      ).toMatchObject({ target: { name: 'The admin' } });

      const everything = await list('limit=100');
      const quiet = await list('limit=100&kind=not_sales');
      expect(everything.data.length - quiet.data.length).toBe(1);
      expect(
        new Set((await list(`actor=${refund!.actor.id}`)).data.map(({ actor }) => actor.name)),
      ).toEqual(new Set(['The admin']));

      const paged: string[] = [];
      for (let cursor: string | null = ''; cursor !== null;) {
        const page: Json<AuditLog> = await list(`limit=2${cursor && `&cursor=${cursor}`}`);
        paged.push(...page.data.map(({ id }) => id));
        cursor = page.nextCursor;
      }
      expect(paged).toEqual(everything.data.map(({ id }) => id));

      const { id: middle, createdAt } = everything.data[2]!;
      const until = (await list(`limit=100&to=${encodeURIComponent(createdAt)}`)).data;
      const since = (await list(`limit=100&from=${encodeURIComponent(createdAt)}`)).data;
      expect([...since, ...until].map(({ id }) => id)).toEqual(everything.data.map(({ id }) => id));
      expect(since.map(({ id }) => id)).toContain(middle);
      expect(
        (await list(`from=${encodeURIComponent(createdAt)}&to=${encodeURIComponent(createdAt)}`))
          .data,
      ).toEqual([]);

      const stranger = await createOrganizer(t, 'nosy');
      expect((await list(`actor=${refund!.actor.id}`, stranger)).data).toEqual([]);
      expect((await seller.owner.request('GET', '/v1/audit-events?kind=gossip')).statusCode).toBe(
        400,
      );
    });

    it('still names an API key that was revoked', async () => {
      const seller = await createOrganizer(t, 'revoker');
      const key = (
        await seller.owner.request('POST', '/v1/api-keys', { body: { name: 'Box office till' } })
      ).json<{ id: string }>();
      expect((await seller.owner.request('DELETE', `/v1/api-keys/${key.id}`)).statusCode).toBe(204);
      const { data } = await read<AuditLog>(
        seller.owner,
        '/v1/audit-events?kind=developers&limit=2',
      );
      expect(data.map(({ action, target }) => [action, target?.name])).toEqual([
        ['api_key.revoked', 'Box office till'],
        ['api_key.created', 'Box office till'],
      ]);
    });
  });

  describe("a buyer's own tickets", () => {
    it("are listed across stores, with seats still being held, and never someone else's", async () => {
      const other = await createOrganizer(t, 'second-store');
      const [here, there] = [await driver.theatre(), await publishedEvent(other.api)];
      const [asha, kabir] = [
        await signUp(t, uniqueEmail('asha'), 'Asha'),
        await signUp(t, uniqueEmail('kabir'), 'Kabir'),
      ];
      await buy(asha, here);
      await buy(kabir, here);
      const waiting = await hold(asha, there, { seller: other, standing: 1 });

      const mine = await read<MyTickets>(asha, '/v1/account/tickets');
      expect(
        mine.tickets.map(({ store, event, seat }) => [store.slug, event.id, seat?.number]),
      ).toEqual([
        [organizer.slug, here.event.id, 1],
        [organizer.slug, here.event.id, 2],
      ]);
      expect(mine.holds).toMatchObject([
        {
          id: waiting,
          store: { slug: other.slug },
          tickets: 3,
          totalMinor: 2 * 250_000 + 99_900,
          bookingFeeMinor: 2 * 8_850 + 3_536,
        },
      ]);
      const { heldAt, expiresAt } = mine.holds[0]!;
      expect(Date.parse(expiresAt) - Date.parse(heldAt)).toBe(HOLD_TTL_SECONDS * 1000);
      expect(
        (await read<MyTickets>(kabir, '/v1/account/tickets')).tickets.map(
          ({ seat }) => seat?.number,
        ),
      ).toEqual([3, 4]);

      t.clock.advance(HOLD_TTL_SECONDS + 1);
      expect((await read<MyTickets>(asha, '/v1/account/tickets')).holds).toEqual([]);
    });

    it('are found however many other stores they only looked at', async () => {
      const buyer = await signUp(t, uniqueEmail('browser'), 'Browser');
      const { holdId } = await buy(buyer, await driver.theatre());
      for (const orgId of await seedOrganizations(20)) {
        await ownerQuery(
          `with place as (insert into venues (org_id, name, timezone, capacity) values ($1, 'V', 'UTC', 1) returning id),
                show as (insert into events (id, org_id, venue_id, name, starts_at, hold_ttl_seconds, max_tickets_per_hold) select $2, $1, id, 'E', now(), 60, 1 from place)
           select 1`,
          [orgId, orgId],
        );
        await ownerQuery(
          `insert into holds (org_id, event_id, buyer_id, status, total_minor, currency, seat_ids, expires_at, created_at)
           select $1, $1, buyer_id, 'released', 0, 'INR', '{}', now(), now() + interval '1 year' from holds where id = $2`,
          [orgId, holdId],
        );
      }
      expect((await read<MyTickets>(buyer, '/v1/account/tickets')).tickets).toHaveLength(2);
    });

    it('need someone to be signed in', async () => {
      expect((await t.http.inject({ method: 'GET', url: '/v1/account/tickets' })).statusCode).toBe(
        401,
      );
    });
  });
});
