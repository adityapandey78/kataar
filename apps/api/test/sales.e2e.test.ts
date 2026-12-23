import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Json, MoneyView, MyTickets, OrderList, OrderView, Receipt, ShowList, ShowSales } from '@kataar/shared';
import { type Checkout, type CheckoutDriver, eventually, HOLD_TTL_SECONDS, openTestStore, orderRefOf, type TestStore } from '@test/checkout-driver.js';
import { eventFor, publishedEvent, type PublishedEvent, smallTheatre, standingClub, type VenueResponse } from '@test/fixtures.js';
import { type Client, createOrganizer, inviteMember, type Organizer, ownerQuery, seedOrganizations, signUp, type TestApp, uniqueEmail } from '@test/support.js';

const HOUR = 3600;
const daysFromNow = (t: TestApp, days: number) => new Date(t.clock.now().getTime() + days * 24 * HOUR * 1000).toISOString();

const read = async <T>(who: Client | Organizer, url: string): Promise<Json<T>> => {
  const res = 'api' in who ? await who.api('GET', url) : await who.request('GET', url);
  if (res.statusCode !== 200) throw new Error(`${url} answered ${res.statusCode}: ${res.body}`);
  return res.json();
};

const adds = ({ salesMinor, refundedMinor, feeMinor, gstMinor, yoursMinor }: Receipt | Json<Receipt>) => salesMinor - refundedMinor - feeMinor - gstMinor === yoursMinor;
const names = (list: Json<ShowList>) => list.shows.map(({ name }) => name);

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
  const hold = async (buyer: Client, onSale: PublishedEvent, { standing = 0, seller = organizer } = {}) => {
    const [stalls, floor] = onSale.venue.sections;
    const { seats } = await read<{ seats: { seatId: string; available: boolean }[] }>(seller, `/v1/events/${onSale.event.id}/seats?sectionId=${stalls!.id}`);
    const res = await buyer.request('POST', `/v1/store/${seller.slug}/events/${onSale.event.id}/holds`, {
      body: {
        seatIds: seats.filter((seat) => seat.available).slice(0, 2).map((seat) => seat.seatId),
        generalAdmission: standing > 0 ? [{ sectionId: floor!.id, quantity: standing }] : [],
      },
    });
    if (res.statusCode !== 201) throw new Error(`Hold refused: ${res.body}`);
    return res.json<{ id: string }>().id;
  };
  const open = async (buyer: Client, holdId: string, seller = organizer) =>
    (await buyer.request('POST', `/v1/store/${seller.slug}/holds/${holdId}/checkout`, { body: { provider: 'razorpay' } })).json<Checkout>();
  const buy = async (buyer: Client, onSale: PublishedEvent, options: { standing?: number; seller?: Organizer } = {}) => {
    const holdId = await hold(buyer, onSale, options);
    const checkout = await open(buyer, holdId, options.seller);
    await driver.deliver(driver.buyerPays(checkout));
    return { holdId, checkout };
  };

  describe('shows', () => {
    it('counts sold, held and free places, and forgets a hold once it has run out', async () => {
      const onSale = await driver.theatre();
      const [first, second] = [await signUp(t, uniqueEmail('first'), 'First'), await signUp(t, uniqueEmail('second'), 'Second')];
      await buy(first, onSale, { standing: 3 });
      await hold(second, onSale, { standing: 1 });

      const during = await read<ShowSales>(organizer, `/v1/events/${onSale.event.id}/sales`);
      expect(during.show).toMatchObject({ capacity: 310, sold: 5, held: 3, available: 302, soldLastHour: 5, sales: { grossMinor: 2 * 250_000 + 3 * 99_900, currency: 'INR' } });
      expect(during.sections.map(({ name, sold, held, available }) => [name, sold, held, available])).toEqual([
        ['Stalls', 2, 2, 6],
        ['Floor', 3, 1, 296],
      ]);
      const listed = (await read<ShowList>(organizer, '/v1/events?limit=100')).shows.find(({ id }) => id === onSale.event.id);
      expect(listed).toEqual(during.show);

      t.clock.advance(HOLD_TTL_SECONDS + 1);
      const after = await read<ShowSales>(organizer, `/v1/events/${onSale.event.id}/sales`);
      expect(after.show).toMatchObject({ sold: 5, held: 0, available: 305 });
      expect(after.sections.map(({ held }) => held)).toEqual([0, 0]);
      t.clock.advance(HOUR);
      expect((await read<ShowSales>(organizer, `/v1/events/${onSale.event.id}/sales`)).show.soldLastHour).toBe(0);
    });

    it('lists what is coming, drafts, and what is over, page by page', async () => {
      const seller = await createOrganizer(t, 'lists');
      const venue = (await seller.api('POST', '/v1/venues', smallTheatre)).json<VenueResponse>();
      const draft = (await seller.api('POST', '/v1/events', eventFor(venue, { name: 'Draft' }))).json<{ id: string }>();
      const publish = async (name: string, days: number) => {
        const event = (await seller.api('POST', '/v1/events', eventFor(venue, { name, startsAt: daysFromNow(t, days) }))).json<{ id: string }>();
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
      expect(drafts.shows).toMatchObject([{ id: draft.id, capacity: 310, sold: 0, available: 310 }]);

      // Started, but people are still at the show
      t.clock.advance(24 * HOUR + 11 * HOUR);
      expect(names(await read<ShowList>(seller, '/v1/events'))).toContain('First');
      t.clock.advance(2 * HOUR);
      expect(names(await read<ShowList>(seller, '/v1/events'))).toEqual(['Second', 'Second too', 'Third']);
      expect(names(await read<ShowList>(seller, '/v1/events?when=over'))).toEqual(['First']);

      t.clock.advance(40 * 24 * HOUR);
      const over = await read<ShowList>(seller, '/v1/events?when=over&limit=2');
      expect(names(over)).toEqual(['Third', 'Second too']);
      expect(names(await read<ShowList>(seller, `/v1/events?when=over&limit=2&cursor=${over.nextCursor}`))).toEqual(['Second', 'First']);
      await seller.api('POST', '/v1/events', eventFor(venue, { name: 'Newer draft' }));
      const newest = await read<ShowList>(seller, '/v1/events?when=draft&limit=1');
      expect(names(newest)).toEqual(['Newer draft']);
      expect(names(await read<ShowList>(seller, `/v1/events?when=draft&limit=1&cursor=${newest.nextCursor}`))).toEqual(['Draft']);
    });

    it('shows gate staff the places but no money, orders or buyers', async () => {
      const onSale = await driver.theatre();
      await buy(await signUp(t, uniqueEmail('buyer'), 'Buyer'), onSale);
      const staff = await inviteMember(t, organizer, 'gate_staff');
      const sales = await read<ShowSales>(staff, `/v1/events/${onSale.event.id}/sales`);
      expect([sales.show.sold, sales.show.sales, sales.money]).toEqual([2, null, null]);
      expect((await read<ShowList>(staff, '/v1/events')).shows.every((show) => show.sales === null)).toBe(true);
      for (const url of ['/v1/orders', '/v1/money', '/v1/orders/019b0000-0000-7000-8000-000000000000']) expect((await staff.request('GET', url)).statusCode).toBe(403);
    });
  });

  describe('orders', () => {
    it('finds an order by its buyer, reference, show and state, newest first', async () => {
      const onSale = await driver.theatre();
      const email = uniqueEmail('percent_sign');
      const buyer = await signUp(t, email, 'Asha Nair');
      const first = await buy(buyer, onSale, { standing: 1 });
      const second = await buy(buyer, onSale);
      const find = async (query: string) => (await read<OrderList>(organizer, `/v1/orders?${query}`)).orders.map(({ id }) => id);

      expect(await find(`eventId=${onSale.event.id}`)).toEqual([second.holdId, first.holdId]);
      expect(await find(`q=${encodeURIComponent(email.toUpperCase())}`)).toEqual([second.holdId, first.holdId]);
      expect(await find(`q=${first.holdId.slice(-8)}`)).toEqual([first.holdId]);
      // % and _ are only themselves
      expect(await find(`q=${encodeURIComponent('percent%sign')}`)).toEqual([]);
      expect(await find(`eventId=${onSale.event.id}&status=refunded`)).toEqual([]);

      const page = await read<OrderList>(organizer, `/v1/orders?eventId=${onSale.event.id}&limit=1`);
      expect(page.orders).toMatchObject([{ id: second.holdId, reference: second.holdId.slice(-8).toUpperCase(), status: 'sold', buyer: { name: 'Asha Nair', email }, tickets: 2, provider: 'razorpay' }]);
      expect(await find(`eventId=${onSale.event.id}&limit=1&cursor=${page.nextCursor}`)).toEqual([first.holdId]);
    });

    it('shows what was bought, how the money divides, and a refund from asking to arriving', async () => {
      const onSale = await driver.theatre();
      const { holdId, checkout } = await buy(await signUp(t, uniqueEmail('refunded'), 'Refunded'), onSale, { standing: 1 });
      const sold = await read<OrderView>(organizer, `/v1/orders/${holdId}`);
      expect(sold.lines.map(({ section, seat, priceMinor, cancelled }) => [section, seat, priceMinor, cancelled])).toEqual([
        ['Stalls', { row: 'A', number: 1 }, 250_000, false],
        ['Stalls', { row: 'A', number: 2 }, 250_000, false],
        ['Floor', null, 99_900, false],
      ]);
      // 2% of 5,999.00 and 18% GST on that
      expect(sold.payment).toMatchObject({ provider: 'razorpay', feeMinor: 11_998, gstMinor: 2_160, yoursMinor: 599_900 - 11_998 - 2_160 });

      await driver.refund(checkout.id);
      await driver.settled(checkout.id, ({ refunds }) => refunds.length === 1);
      const going = await read<OrderView>(organizer, `/v1/orders/${holdId}`);
      expect([going.status, going.lines.every(({ cancelled }) => cancelled), going.refunds]).toMatchObject(['refunding', true, [{ reason: 'organizer_request', status: 'pending', amountMinor: 599_900 }]]);
      const { money, show } = await read<ShowSales>(organizer, `/v1/events/${onSale.event.id}/sales`);
      expect(money).toEqual({ currency: 'INR', salesMinor: 599_900, refundedMinor: 599_900, feeMinor: 0, gstMinor: 0, yoursMinor: 0 });
      expect([show.sold, show.available, show.sales?.grossMinor]).toEqual([0, 310, 0]);
    });

    it('lists box office sales without a buyer, and leaves out holds that were only let go', async () => {
      const onSale = await driver.theatre();
      const boxOffice = await driver.heldSeats(onSale);
      await organizer.api('POST', `/v1/holds/${boxOffice.id}/confirm`);
      await driver.heldSeats(onSale);
      const { orders } = await read<OrderList>(organizer, `/v1/orders?eventId=${onSale.event.id}`);
      expect(orders).toMatchObject([{ id: boxOffice.id, buyer: null, provider: null, tickets: 2, status: 'sold' }]);
      expect(await read<OrderView>(organizer, `/v1/orders/${boxOffice.id}`)).toMatchObject({ checkoutId: null, payment: null, refunds: [] });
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
      expect(orders).toMatchObject([{ id: holdId, status: 'refunding', tickets: 0, totalMinor: 500_000 }]);
      expect((await read<ShowSales>(organizer, `/v1/events/${onSale.event.id}/sales`)).money).toBeNull();
      const mine = await read<MyTickets>(buyer, '/v1/account/tickets');
      expect([mine.tickets, mine.refunds]).toMatchObject([[], [{ reason: 'late_payment', status: 'pending', amountMinor: 500_000 }]]);
    });

    it('does not find another organization\'s order or show', async () => {
      const onSale = await driver.theatre();
      const { holdId } = await buy(await signUp(t, uniqueEmail('other'), 'Other'), onSale);
      const stranger = await createOrganizer(t, 'stranger');
      expect((await stranger.api('GET', `/v1/orders/${holdId}`)).statusCode).toBe(404);
      expect((await stranger.api('GET', `/v1/events/${onSale.event.id}/sales`)).statusCode).toBe(404);
      expect(await read<OrderList>(stranger, `/v1/orders?eventId=${onSale.event.id}`)).toEqual({ orders: [], nextCursor: null });
      expect(await read<MoneyView>(stranger, '/v1/money')).toEqual({ totals: [], shows: [] });
    });

    it.each(['/v1/orders?limit=0', '/v1/orders?limit=101', '/v1/orders?cursor=nonsense', '/v1/orders?status=lost', '/v1/orders?q=a', '/v1/orders?refundRefused=1', '/v1/events?when=never'])('refuses %s', async (url) => {
      expect((await organizer.api('GET', url)).statusCode).toBe(400);
    });
  });

  it('follows a refund that arrives, one that is refused, and a payment made twice', async () => {
    const seller = await createOrganizer(t, 'refunds');
    const onSale = await publishedEvent(seller.api);
    const buyOne = async (label: string) => buy(await signUp(t, uniqueEmail(label), label), onSale, { seller });
    const [arrived, refused, twice, kept] = [await buyOne('arrived'), await buyOne('refused'), await buyOne('twice'), await buyOne('kept')];
    const giveBack = ({ checkout }: typeof kept) => seller.api('POST', `/v1/checkouts/${checkout.id}/refund`);
    const settled = (done: (orders: Json<OrderList>['orders']) => boolean) => eventually(async () => (await read<OrderList>(seller, '/v1/orders')).orders, done);

    await giveBack(arrived);
    const pending = await eventually(() => testStore.fake.refundsOf(driver.paymentIdsOf(orderRefOf(arrived.checkout))[0]!)[0]);
    await driver.deliver(testStore.fake.razorpayRefundSettles(pending!.id));
    await giveBack(refused);
    const [lost] = await eventually(() => testStore.fake.refundsOf(driver.paymentIdsOf(orderRefOf(refused.checkout))[0]!), (found) => found.length > 0);
    await driver.deliver(testStore.fake.razorpayRefundSettles(lost!.id, 'failed'));
    await driver.deliver(driver.buyerPays(twice.checkout));
    await settled((orders) => orders.some((order) => order.refundRefused) && orders.some((order) => order.status === 'refunded'));

    const find = async (query: string) => (await read<OrderList>(seller, `/v1/orders?${query}`)).orders.map(({ id }) => id);
    expect(await find('status=refunded')).toEqual([arrived.holdId]);
    expect(await find('status=refunding')).toEqual([refused.holdId]);
    expect(await find('status=sold')).toEqual([kept.holdId, twice.holdId]);
    expect(await find('refundRefused=true')).toEqual([refused.holdId]);
    expect((await read<OrderView>(seller, `/v1/orders/${twice.holdId}`)).refunds).toMatchObject([{ reason: 'duplicate_payment' }]);
    const { totals } = await read<MoneyView>(seller, '/v1/money');
    // The refused refund and the second payment are still owed; the one that arrived is not
    expect(totals).toMatchObject([{ salesMinor: 4 * 500_000, refundedMinor: 2 * 500_000, owedToBuyersMinor: 2 * 500_000 }]);
    expect(totals.every(adds)).toBe(true);
  });

  it('adds up money per currency, with box office sales and what is owed to buyers beside it', async () => {
    const seller = await createOrganizer(t, 'money');
    const [paid, clubNight] = [await publishedEvent(seller.api), await publishedEvent(seller.api, standingClub(50))];
    const buyer = await signUp(t, uniqueEmail('money'), 'Money');
    await buy(buyer, paid, { seller });
    const { checkout } = await buy(await signUp(t, uniqueEmail('back'), 'Back'), paid, { seller });
    await seller.api('POST', `/v1/checkouts/${checkout.id}/refund`);
    const boxOffice = await seller.api('POST', `/v1/events/${clubNight.event.id}/holds`, { generalAdmission: [{ sectionId: clubNight.venue.sections[0]!.id, quantity: 2 }] });
    await seller.api('POST', `/v1/holds/${boxOffice.json<{ id: string }>().id}/confirm`);

    const { totals, shows } = await read<MoneyView>(seller, '/v1/money');
    expect(totals).toEqual([
      { currency: 'INR', salesMinor: 1_000_000, refundedMinor: 500_000, feeMinor: 10_000, gstMinor: 1_800, yoursMinor: 488_200, owedToBuyersMinor: 500_000, outsideMinor: 199_800 },
    ]);
    expect(shows.map(({ event }) => event.id)).toEqual([paid.event.id]);
    expect([...totals, ...shows].every(adds)).toBe(true);
  });

  describe('a buyer\'s own tickets', () => {
    it('are listed across stores, with seats still being held, and never someone else\'s', async () => {
      const other = await createOrganizer(t, 'second-store');
      const [here, there] = [await driver.theatre(), await publishedEvent(other.api)];
      const [asha, kabir] = [await signUp(t, uniqueEmail('asha'), 'Asha'), await signUp(t, uniqueEmail('kabir'), 'Kabir')];
      await buy(asha, here);
      await buy(kabir, here);
      const waiting = await hold(asha, there, { seller: other, standing: 1 });

      const mine = await read<MyTickets>(asha, '/v1/account/tickets');
      expect(mine.tickets.map(({ store, event, seat }) => [store.slug, event.id, seat?.number])).toEqual([
        [organizer.slug, here.event.id, 1],
        [organizer.slug, here.event.id, 2],
      ]);
      expect(mine.holds).toMatchObject([{ id: waiting, store: { slug: other.slug }, tickets: 3, totalMinor: 2 * 250_000 + 99_900 }]);
      const { heldAt, expiresAt } = mine.holds[0]!;
      expect(Date.parse(expiresAt) - Date.parse(heldAt)).toBe(HOLD_TTL_SECONDS * 1000);
      expect((await read<MyTickets>(kabir, '/v1/account/tickets')).tickets.map(({ seat }) => seat?.number)).toEqual([3, 4]);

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
      expect((await t.http.inject({ method: 'GET', url: '/v1/account/tickets' })).statusCode).toBe(401);
    });
  });
});
