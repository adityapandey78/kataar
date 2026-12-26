import { Client as Database } from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it, onTestFinished, vi } from 'vitest';
import {
  toBuyerPrice,
  type EventDetails,
  type EventSetup,
  type Json,
  type MyTickets,
  type OrderView,
  type PaidBy,
  type PayoutsView,
  type SeriesDates,
  type StoreHome,
  type TicketView,
  type WishedEvents,
} from '@kataar/shared';
import { ModerationService } from '@/modules/catalog/services/moderation.service.js';
import {
  type Checkout,
  CheckoutDriver,
  ledgerFor,
  openTestStore,
  type ProviderName,
  type TestStore,
} from '@test/checkout-driver.js';
import {
  eventFor,
  type PublishedEvent,
  publishedEvent,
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
  signInWithCode,
} from '@test/support.js';

const DAY = 24 * 3600;
/** For a ticket of 999 rupees, booking fee included. */
const PAID = 103_436;

describe('an event that is moved to another date (e2e)', () => {
  let store: TestStore;
  let organizer: Organizer;
  let driver: CheckoutDriver;

  beforeAll(async () => {
    store = await openTestStore('moves');
    ({ organizer, driver } = store);
  });
  afterAll(() => store.close());

  /** From now, by the clock of the app. */
  const inDays = (days: number) =>
    new Date(store.t.clock.now().getTime() + days * DAY * 1000).toISOString();
  const move = async (eventId: string, body: object, by: Pick<Organizer, 'owner'> = organizer) => {
    const answer = await by.owner.request('PUT', `/v1/events/${eventId}/date`, { body });
    return {
      http: answer.statusCode,
      code: answer.json<{ code?: string }>().code,
      body: answer.json<Json<EventSetup>>(),
    };
  };
  const cancel = (id: string) => organizer.owner.request('POST', `/v1/events/${id}/cancel`);
  const read = async (id: string) =>
    (await organizer.api('GET', `/v1/events/${id}`)).json<Json<EventSetup>>();
  const audited = (targetId: string, action = 'event.date_changed') =>
    ownerQuery<{ metadata: Record<string, unknown>; actor_id: string }>(
      'select metadata, actor_id from audit_events where org_id = $1 and target_id = $2 and action = $3',
      [organizer.orgId, targetId, action],
    );
  /** Whom a mail about a new date waits for: no worker runs here. `trust.e2e.test.ts` sends them. */
  const told = async (eventId: string) =>
    (
      await ownerQuery<{ email: string }>(
        `select email from mail_queue join "user" on "user".id = user_id where event_id = $1 and kind = 'holder.moved' order by email`,
        [eventId],
      )
    ).map(({ email }) => email);

  const club = (more: Record<string, unknown> = {}, price?: number, batches?: object[]) =>
    publishedEvent(
      organizer.api,
      standingClub(100),
      { startsAt: inDays(20), ...more },
      price,
      batches,
    );
  const floorOf = ({ venue }: { venue: VenueResponse }) => venue.sections.at(-1)!.id;
  const shop = (path: string) => `${store.store}${path}`;
  const person = async () => {
    const client = await signInWithCode(store.t);
    const { email } = (await client.request('GET', '/v1/auth/get-session')).json<{
      user: { email: string };
    }>().user;
    return { client, email };
  };
  type Person = Awaited<ReturnType<typeof person>>;
  const holdBy = async ({ client }: Person, event: PublishedEvent, quantity = 1) =>
    (
      await client.request('POST', shop(`/events/${event.event.id}/holds`), {
        body: { generalAdmission: [{ sectionId: floorOf(event), quantity }] },
      })
    ).json<{ id: string }>().id;
  const pays = async ({ client }: Person, holdId: string, provider: ProviderName = 'stripe') => {
    const checkout = (
      await client.request('POST', shop(`/holds/${holdId}/checkout`), { body: { provider } })
    ).json<Checkout>();
    await driver.deliver(driver.buyerPays(checkout));
    const { bookingId } = await driver.settled(checkout.id, ({ status }) => status === 'completed');
    return {
      checkout,
      bookingId: bookingId!,
      payment: () =>
        driver.paymentIdsOf(checkout.clientParams!.clientSecret!.split('_secret_')[0]!)[0]!,
    };
  };
  const buys = async (who: Person, event: PublishedEvent, quantity = 1, provider?: ProviderName) =>
    pays(who, await holdBy(who, event, quantity), provider);
  const claims = async ({ client }: Person, holdId: string) =>
    (await client.request('POST', shop(`/holds/${holdId}/claim`))).json<{ id: string }>().id;
  const soldAtTheDoor = async (event: PublishedEvent) => {
    const { id } = (
      await organizer.api('POST', `/v1/events/${event.event.id}/holds`, {
        generalAdmission: [{ sectionId: floorOf(event), quantity: 1 }],
      })
    ).json<{ id: string }>();
    return (await organizer.api('POST', `/v1/holds/${id}/confirm`)).json<{ id: string }>().id;
  };
  const wallet = async ({ client }: { client: Client }) =>
    (await client.request('GET', shop('/tickets'))).json<Json<{ tickets: TicketView[] }>>().tickets;
  const giveBack = async (
    { client }: { client: Client },
    bookingId: string,
    slug = organizer.slug,
  ) => {
    const answer = await client.request('POST', `/v1/store/${slug}/bookings/${bookingId}/return`);
    return answer.statusCode === 204
      ? 204
      : (answer.json<{ code?: string }>().code ?? answer.statusCode);
  };
  /**
   * While somebody else holds a lock. `waits` is until so many connections of the app stand behind another one, each behind the lock or
   * behind one that is.
   */
  const whileLocked = async (
    lock: string,
    values: unknown[],
    meanwhile: (
      waits: (connections: number) => Promise<void>,
      letGo: () => Promise<unknown>,
    ) => Promise<void>,
  ) => {
    const someone = new Database({ connectionString: inject('ownerDatabaseUrl') });
    await someone.connect();
    const waits = (connections: number) =>
      vi.waitFor(async () => {
        const { rows } = await someone.query(
          'select 1 from pg_stat_activity where application_name = $1 and cardinality(pg_blocking_pids(pid)) > 0',
          [store.t.connectionName],
        );
        expect(rows).toHaveLength(connections);
      }, 5_000);
    try {
      await someone.query('begin');
      await someone.query(lock, values);
      await meanwhile(waits, () => someone.query('commit'));
    } finally {
      await someone.end();
    }
  };
  const refundsAt = (paymentId: string) =>
    store.fake.refundsOf(paymentId).map(({ amount }) => amount);
  const left = async ({ event }: PublishedEvent) =>
    (await organizer.api('GET', `/v1/events/${event.id}/availability`))
      .json<{ sections: { available: number }[] }>()
      .sections.at(-1)!.available;

  it('is on the new date everywhere, and everybody with a ticket is told once, however many orders they have', async () => {
    const startsAt = inDays(20);
    const event = await club({
      startsAt,
      endsAt: inDays(20.125),
      doorsAt: inDays(19.95),
      salesEndAt: inDays(19),
    });
    const { id } = event.event;
    const [asha, bilal, looker] = [await person(), await person(), await person()];
    const first = await buys(asha, event, 2);
    await buys(asha, event);
    await buys(bilal, event);
    await soldAtTheDoor(event);
    await holdBy(looker, event);
    await looker.client.request('PUT', `/v1/account/saved/${id}`);

    const by = 7 * DAY * 1000;
    const later = (iso: string | null) => new Date(Date.parse(iso!) + by).toISOString();
    const before = await read(id);
    const answer = await move(id, { startsAt: later(startsAt), version: before.version });
    expect(answer).toMatchObject({
      http: 200,
      body: {
        startsAt: later(startsAt),
        endsAt: later(before.endsAt),
        doorsAt: later(before.doorsAt),
        salesEndAt: later(before.salesEndAt),
        status: 'on_sale',
      },
    });
    expect(await told(id)).toEqual([asha.email, bilal.email].toSorted());
    expect((await audited(id)).map(({ metadata }) => metadata)).toMatchObject([
      { startsAt: later(startsAt), startsAtBefore: startsAt, endsAtBefore: before.endsAt },
    ]);

    expect(
      (await asha.client.request('GET', shop(`/events/${id}`))).json<Json<EventDetails>>(),
    ).toMatchObject({ startsAt: later(startsAt), doorsAt: later(before.doorsAt) });
    expect(
      (await asha.client.request('GET', store.store))
        .json<Json<StoreHome>>()
        .events.find((one) => one.id === id),
    ).toMatchObject({ startsAt: later(startsAt) });
    expect(
      (await looker.client.request('GET', '/v1/account/wishes/events')).json<Json<WishedEvents>>()
        .events,
    ).toMatchObject([{ id, startsAt: later(startsAt) }]);
    const mine = (await asha.client.request('GET', '/v1/account/tickets')).json<Json<MyTickets>>()
      .tickets;
    expect(mine).toHaveLength(3);
    for (const ticket of mine) {
      expect(ticket).toMatchObject({
        status: 'valid',
        event: { startsAt: later(startsAt) },
        moved: { from: startsAt, currency: 'INR' },
      });
    }
    expect(mine.find(({ bookingId }) => bookingId === first.bookingId)?.moved?.paidMinor).toBe(
      2 * PAID,
    );
    expect(
      (await asha.client.request('GET', shop(`/tickets/${mine[0]!.id}/codes`))).statusCode,
    ).toBe(200);
  });

  it('is moved once when it is asked for several times, and refuses who looks at an older state', async () => {
    const event = await club();
    const { id } = event.event;
    const buyer = await person();
    await buys(buyer, event);
    const { version } = await read(id);
    const to = { startsAt: inDays(30), version };
    expect(
      (await Promise.all([move(id, to), move(id, to), move(id, to)])).map(({ http }) => http),
    ).toEqual([200, 200, 200]);
    // As when no answer came the first time
    expect((await move(id, to)).http).toBe(200);
    expect(await told(id)).toEqual([buyer.email]);
    expect(await audited(id)).toHaveLength(1);
    expect(await move(id, { startsAt: inDays(40), version })).toMatchObject({
      http: 409,
      code: 'event.changed',
    });

    // Another change is another mail
    expect((await move(id, { startsAt: inDays(40) })).http).toBe(200);
    expect(await told(id)).toEqual([buyer.email, buyer.email]);
    expect((await wallet(buyer))[0]!.moved!.from).toBe(
      (await audited(id)).map(({ metadata }) => metadata.startsAtBefore as string).toSorted()[0],
    );
  });

  describe('while somebody is buying', () => {
    it('waits for a booking that is being written, and tells its buyer too', async () => {
      const event = await club({}, 0);
      const { id } = event.event;
      const buyer = await person();
      const holdId = await holdBy(buyer, event);
      // Stops the claim after its booking is written: it has to change these places next
      await whileLocked(
        'select 1 from ga_buckets where event_id = $1 for update',
        [id],
        async (waits, letGo) => {
          const claiming = claims(buyer, holdId);
          await waits(1);
          const moving = move(id, { startsAt: inDays(30) });
          await waits(2);
          await letGo();
          await claiming;
          expect((await moving).http).toBe(200);
        },
      );
      expect(await told(id)).toEqual([buyer.email]);
    });

    it('tells whoever chose the old date and pays only now, and nobody who chose the new one', async () => {
      const event = await club();
      const { id } = event.event;
      const [slow, late] = [await person(), await person()];
      const held = await holdBy(slow, event);
      await move(id, { startsAt: inDays(30) });
      expect(await told(id)).toEqual([]);

      const order = await pays(slow, held);
      const other = await buys(late, event);
      expect(await told(id)).toEqual([slow.email]);
      expect([(await wallet(slow))[0]!.moved, (await wallet(late))[0]!.moved]).toEqual([
        expect.objectContaining({ paidMinor: PAID }),
        null,
      ]);
      expect(await giveBack(late, other.bookingId)).toBe('return.not_moved');
      expect(await giveBack(slow, order.bookingId)).toBe(204);
    });
  });

  describe('lets its buyers give their tickets back', () => {
    it('for all of their money, with one press, and once', async () => {
      const event = await club();
      const { id } = event.event;
      const buyer = await person();
      const order = await buys(buyer, event, 2);
      expect(await giveBack(buyer, order.bookingId)).toBe('return.not_moved');
      await move(id, { startsAt: inDays(30) });
      const before = await left(event);

      expect(
        await Promise.all([
          giveBack(buyer, order.bookingId),
          giveBack(buyer, order.bookingId),
          giveBack(buyer, order.bookingId),
        ]),
      ).toEqual([204, 204, 204]);
      const checkout = await driver.settled(
        order.checkout.id,
        ({ status }) => status === 'refunded',
      );
      expect(checkout.refunds).toMatchObject([
        { reason: 'buyer_request', status: 'succeeded', amountMinor: 2 * PAID },
      ]);
      expect(await giveBack(buyer, order.bookingId)).toBe(204);
      expect(refundsAt(order.payment())).toEqual([2 * PAID]);
      expect(await left(event)).toBe(before + 2);
      expect((await wallet(buyer)).map(({ status }) => status)).toEqual(['cancelled', 'cancelled']);
      expect(await audited(order.bookingId, 'booking.returned')).toMatchObject([
        { actor_id: expect.any(String) },
      ]);
      const ledger = await ledgerFor(order.checkout.id, checkout.refunds[0]!.id);
      expect(Object.values(ledger).every((balance) => balance === 0)).toBe(true);
      expect(
        (await organizer.api('GET', `/v1/orders/${order.checkout.holdId}`)).json<Json<OrderView>>(),
      ).toMatchObject({ status: 'refunded', refunds: [{ reason: 'buyer_request' }] });
      // Another mail about the same move would find nothing to say, and a second move has nobody to tell
      await move(id, { startsAt: inDays(35) });
      expect(await told(id)).toEqual([buyer.email]);
    });

    it('also when they were free', async () => {
      const event = await club({}, 0);
      const buyer = await person();
      const bookingId = await claims(buyer, await holdBy(buyer, event));
      await move(event.event.id, { startsAt: inDays(30) });
      expect(await Promise.all([giveBack(buyer, bookingId), giveBack(buyer, bookingId)])).toEqual([
        204, 204,
      ]);
      expect(await audited(bookingId, 'booking.returned')).toHaveLength(1);
      expect(await left(event)).toBe(100);
    });

    it('bought in a batch: they get what they paid, and the places sell at the price of now', async () => {
      const event = await club({}, 99_900, [
        { name: 'Early bird', priceMinor: 50_000, quantity: 2 },
      ]);
      const buyer = await person();
      const order = await buys(buyer, event, 2);
      const paid = toBuyerPrice(50_000).priceMinor * 2;
      await move(event.event.id, { startsAt: inDays(30) });
      expect((await wallet(buyer))[0]!.moved!.paidMinor).toBe(paid);
      expect(
        await Promise.all([giveBack(buyer, order.bookingId), giveBack(buyer, order.bookingId)]),
      ).toEqual([204, 204]);
      await driver.settled(order.checkout.id, ({ status }) => status === 'refunded');
      expect(refundsAt(order.payment())).toEqual([paid]);
      expect(await left(event)).toBe(100);
      expect(
        await ownerQuery('select held, sold from batch_buckets where event_id = $1', [
          event.event.id,
        ]),
      ).toEqual([{ held: 0, sold: 2 }]);
      const again = await holdBy(buyer, event);
      expect(await ownerQuery('select total_minor from holds where id = $1', [again])).toEqual([
        { total_minor: '99900' },
      ]);
    });

    it('while the organizer refunds the same order: the money is sent once', async () => {
      const event = await club();
      const buyer = await person();
      const order = await buys(buyer, event);
      await move(event.event.id, { startsAt: inDays(30) });
      const [own] = await Promise.all([
        giveBack(buyer, order.bookingId),
        driver.refund(order.checkout.id),
      ]);
      expect(own).toBe(204);
      const checkout = await driver.settled(
        order.checkout.id,
        ({ status }) => status === 'refunded',
      );
      expect(checkout.refunds).toHaveLength(1);
      expect(refundsAt(order.payment())).toEqual([PAID]);
    });

    it('for seven days, or until it begins', async () => {
      const [soon, far] = [await club(), await club()];
      const buyer = await person();
      const orders = await Promise.all([buys(buyer, soon), buys(buyer, far)]);
      await move(soon.event.id, { startsAt: inDays(2) });
      await move(far.event.id, { startsAt: inDays(30) });
      store.t.clock.advance(2 * DAY);
      expect(await giveBack(buyer, orders[0]!.bookingId)).toBe('return.too_late');
      store.t.clock.advance(5 * DAY - 60);
      const again = await buys(buyer, far);
      expect(await giveBack(buyer, again.bookingId)).toBe('return.not_moved');
      store.t.clock.advance(120);
      expect(await giveBack(buyer, orders[1]!.bookingId)).toBe('return.too_late');
    });

    it('for seven days from the last move, and the wallet names the very moment', async () => {
      const event = await club({ startsAt: inDays(40) });
      const buyer = await person();
      const [one, two] = [await buys(buyer, event), await buys(buyer, event)];
      const until = async () =>
        (await wallet(buyer)).map(({ moved }) => Date.parse(moved!.returnBy!));
      await move(event.event.id, { startsAt: inDays(45) });
      const [first] = await until();
      store.t.clock.advance(5 * DAY);
      await move(event.event.id, { startsAt: inDays(50) });
      const [last, same] = await until();
      expect(same).toBe(last);
      // A little more, for the time between the two requests
      expect((last! - first!) / 1000).toBeGreaterThanOrEqual(5 * DAY);
      expect((last! - first!) / 1000).toBeLessThan(5 * DAY + 60);

      const secondsLeft = () => (last! - store.t.clock.now().getTime()) / 1000;
      store.t.clock.advance(secondsLeft() - 30);
      expect(await giveBack(buyer, one.bookingId)).toBe(204);
      store.t.clock.advance(secondsLeft());
      expect(await giveBack(buyer, two.bookingId)).toBe('return.too_late');
    });

    it('not once it is cancelled: their money is on its way without them', async () => {
      const event = await club();
      const { id } = event.event;
      const buyer = await person();
      const { bookingId } = await buys(buyer, event);
      await move(id, { startsAt: inDays(30) });
      // By hand, so that no refund of the cancellation can come first
      await ownerQuery("update events set status = 'closed', cancelled_at = $2 where id = $1", [
        id,
        store.t.clock.now(),
      ]);
      expect(await giveBack(buyer, bookingId)).toBe('return.event_cancelled');
    });

    it('but not what they paid to the organizer and not to Kataar: for that they ask whoever has the money', async () => {
      const event = await club();
      const buyer = await person();
      const confirmed = async (paidBy: PaidBy) =>
        (
          await organizer.api('POST', `/v1/holds/${await holdBy(buyer, event)}/confirm`, { paidBy })
        ).json<{ id: string }>().id;
      const [cash, present] = [await confirmed('cash'), await confirmed('free')];
      await move(event.event.id, { startsAt: inDays(30) });
      const offers = Object.fromEntries(
        (await wallet(buyer)).map(({ bookingId, moved }) => [bookingId, moved!.returnBy]),
      );
      expect(offers).toEqual({ [cash]: null, [present]: expect.any(String) });
      expect(await giveBack(buyer, cash)).toBe('return.paid_outside');
      expect(await giveBack(buyer, present)).toBe(204);
      expect((await wallet(buyer)).find(({ bookingId }) => bookingId === cash)).toMatchObject({
        status: 'valid',
      });
      expect(await audited(cash, 'booking.returned')).toEqual([]);
    });

    it('and nobody else’s', async () => {
      const event = await club();
      const [buyer, stranger] = [await person(), await person()];
      const { bookingId } = await buys(buyer, event);
      const atTheDoor = await soldAtTheDoor(event);
      await move(event.event.id, { startsAt: inDays(30) });
      const other = await createOrganizer(store.t, 'move-other');
      expect(await giveBack(stranger, bookingId)).toBe(404);
      expect(await giveBack(buyer, atTheDoor)).toBe(404);
      expect(await giveBack(buyer, bookingId, other.slug)).toBe(404);
      expect(
        (await store.t.http.inject({ method: 'POST', url: shop(`/bookings/${bookingId}/return`) }))
          .statusCode,
      ).toBe(401);
      expect((await wallet(buyer))[0]!.status).toBe('valid');
    });
  });

  describe('may be moved', () => {
    it('by those who may also move money, and by nobody else', async () => {
      const { id } = (await club()).event;
      const to = { startsAt: inDays(30) };
      expect((await move(id, to, await createOrganizer(store.t, 'move-stranger'))).http).toBe(404);
      // It writes to every buyer and opens all of their orders to be given back, so a key that has leaked cannot
      expect((await organizer.api('PUT', `/v1/events/${id}/date`, to)).json()).toMatchObject({
        statusCode: 403,
        code: 'event.move_needs_person',
      });
      for (const role of ['event_manager', 'finance', 'support', 'gate_staff'] as const) {
        const member = await inviteMember(store.t, organizer, role);
        expect([
          role,
          (await member.request('PUT', `/v1/events/${id}/date`, { body: to })).statusCode,
        ]).toEqual([role, 403]);
      }
      expect(await audited(id)).toEqual([]);
      const admin = await inviteMember(store.t, organizer, 'admin');
      expect((await admin.request('PUT', `/v1/events/${id}/date`, { body: to })).statusCode).toBe(
        200,
      );
    });

    it('while it is on sale or closed, but not as a draft, stopped, cancelled or begun', async () => {
      const venue = (await organizer.api('POST', '/v1/venues', smallTheatre)).json<VenueResponse>();
      const draft = (await organizer.api('POST', '/v1/events', eventFor(venue))).json<{
        id: string;
      }>();
      const to = { startsAt: inDays(30) };
      expect(await move(draft.id, to)).toMatchObject({ http: 409, code: 'event.not_published' });

      const event = await club();
      const { id } = event.event;
      await organizer.api('POST', `/v1/events/${id}/close`);
      expect(await move(id, to)).toMatchObject({ http: 200, body: { status: 'closed' } });
      const rulings = store.t.app.get(ModerationService);
      await rulings.stopSales(id, 'We are asking the venue.');
      expect(await move(id, { startsAt: inDays(31) })).toMatchObject({
        http: 409,
        code: 'event.stopped',
      });
      await rulings.liftStop(id);
      await cancel(id);
      expect(await move(id, { startsAt: inDays(31) })).toMatchObject({
        http: 409,
        code: 'event.cancelled',
      });

      const begun = await club({ startsAt: inDays(0.01) });
      store.t.clock.advance(0.02 * DAY);
      expect(await move(begun.event.id, to)).toMatchObject({
        http: 409,
        code: 'event.has_started',
      });
    });

    it('to an earlier time only when its buyers have a day to hear of it, and to a later one at any time', async () => {
      const event = await club({ startsAt: inDays(3) });
      const { id } = event.event;
      expect(await move(id, { startsAt: inDays(0.99) })).toMatchObject({
        http: 422,
        code: 'event.moved_too_soon',
      });
      expect((await move(id, { startsAt: inDays(1.01) })).http).toBe(200);
      // Half an hour earlier than now, and tomorrow is too near
      expect(await move(id, { startsAt: inDays(0.99) })).toMatchObject({
        code: 'event.moved_too_soon',
      });
      // An evening with rain begins two hours later
      const tonight = await club({ startsAt: inDays(0.1) });
      expect((await move(tonight.event.id, { startsAt: inDays(0.2) })).http).toBe(200);
    });

    it('three times a day, and not a fourth time, however many ask at once', async () => {
      const { id } = (await club()).event;
      const first = { startsAt: inDays(30) };
      expect((await move(id, first)).http).toBe(200);
      const days = [31, 32, 33, 34];
      const answers = await Promise.all(days.map((day) => move(id, { startsAt: inDays(day) })));
      expect(answers.map(({ http, code }) => code ?? http).toSorted()).toEqual([
        200,
        200,
        'event.moved_too_often',
        'event.moved_too_often',
      ]);
      const moves = await audited(id);
      expect(moves).toHaveLength(3);
      const { startsAt } = await read(id);
      const refused = await organizer.owner.request('PUT', `/v1/events/${id}/date`, {
        body: first,
      });
      expect(refused.statusCode).toBe(409);
      const { againAt } = refused.json<{ details: { againAt: string } }>().details;
      // The one that is there already is no other move
      expect((await move(id, { startsAt })).http).toBe(200);
      expect(await audited(id)).toHaveLength(3);

      const seconds = (Date.parse(againAt) - store.t.clock.now().getTime()) / 1000;
      expect(seconds).toBeGreaterThan(DAY - 60);
      store.t.clock.advance(seconds - 5);
      expect((await move(id, first)).code).toBe('event.moved_too_often');
      store.t.clock.advance(5);
      expect((await move(id, first)).http).toBe(200);
    });

    it('with an end that stays what it was: a guess, or said', async () => {
      const guessed = await club({ endsAt: inDays(20.125), endIsGuess: true });
      const said = await club({ endsAt: inDays(20.125) });
      const to = inDays(30);
      const shape = ({
        body: { startsAt, endsAt, endIsGuess },
      }: Awaited<ReturnType<typeof move>>) => ({
        startsAt,
        hours: Math.round((Date.parse(endsAt!) - Date.parse(startsAt)) / 3_600_000),
        endIsGuess,
      });
      expect(shape(await move(guessed.event.id, { startsAt: to }))).toEqual({
        startsAt: to,
        hours: 3,
        endIsGuess: true,
      });
      expect(shape(await move(said.event.id, { startsAt: to }))).toEqual({
        startsAt: to,
        hours: 3,
        endIsGuess: false,
      });
      // Whoever says the end has said it
      const next = inDays(31);
      expect(
        shape(await move(guessed.event.id, { startsAt: next, endsAt: inDays(31.25) })),
      ).toEqual({ startsAt: next, hours: 6, endIsGuess: false });
    });

    it('to a time that can be, and never to another venue', async () => {
      const event = await club({
        startsAt: inDays(20),
        endsAt: inDays(20.1),
        salesOpenAt: inDays(5),
      });
      const { id } = event.event;
      const { startsAt } = await read(id);
      const refusals = {
        past: { startsAt: inDays(-1) },
        same: { startsAt, endsAt: inDays(20.2) },
        backwards: { startsAt: inDays(30), endsAt: inDays(29) },
        doors: { startsAt: inDays(30), doorsAt: inDays(31) },
        opening: { startsAt: inDays(4) },
      };
      const answers = Object.fromEntries(
        await Promise.all(
          Object.entries(refusals).map(async ([why, body]) => [why, (await move(id, body)).code]),
        ),
      );
      expect(answers).toEqual({
        past: 'event.starts_in_past',
        same: 'event.same_start',
        backwards: 'event.ends_before_start',
        doors: 'event.invalid_doors',
        opening: 'event.sales_open_after_start',
      });
      expect((await move(id, { startsAt: inDays(30), venueId: event.venue.id })).http).toBe(400);
      expect((await move(id, { startsAt: 'next Friday' })).http).toBe(400);
      expect((await move(id, { startsAt: inDays(30), endsAt: null })).http).toBe(400);
      expect((await read(id)).startsAt).toBe(startsAt);
    });
  });

  /** Three dates and a pass for all of them, on sale. The pass has places of its own, or the same ones would be sold twice. */
  const seriesOnSale = async (priceMinor = 99_900, ofPass: object = {}, passBatches?: object[]) => {
    const venue = (
      await organizer.api('POST', '/v1/venues', standingClub(100))
    ).json<VenueResponse>();
    const starts = [40, 47, 54].map(inDays) as [string, string, string];
    const sectionId = floorOf({ venue });
    const selling = (places: number, about: object, batches?: object[]) =>
      eventFor(venue, {
        ticketTypes: [
          { name: 'Floor', priceMinor, currency: 'INR', sectionIds: [sectionId], batches },
        ],
        sectionLimits: [{ sectionId, places }],
        startsAt: starts[0],
        ...about,
      });
    const first = (
      await organizer.api(
        'POST',
        '/v1/events',
        selling(60, { moreDates: starts.slice(1).map((startsAt) => ({ startsAt })) }),
      )
    ).json<Json<EventSetup>>();
    await organizer.api('POST', `/v1/events/${first.id}/publish?dates=coming`);
    const pass = (
      await organizer.api(
        'POST',
        '/v1/events',
        selling(
          40,
          { name: 'All of them', endsAt: starts[2], passFor: first.id, ...ofPass },
          passBatches,
        ),
      )
    ).json<Json<EventSetup>>();
    expect((await organizer.api('POST', `/v1/events/${pass.id}/publish`)).statusCode).toBe(200);
    const ids = (
      await ownerQuery<{ id: string }>(
        'select id from events where series_id = $1 and not is_pass order by starts_at',
        [first.id],
      )
    ).map(({ id }) => id) as [string, string, string];
    return {
      starts,
      first,
      pass,
      ids,
      at: (id: string): PublishedEvent => ({
        venue,
        event: { id, status: 'on_sale', ticketTypes: [] },
      }),
    };
  };

  it('as one date of a series, alone, never onto another date, and whoever has a pass hears of it too', async () => {
    const { starts, first, pass, ids, at } = await seriesOnSale();
    const [withPass, both, onThird] = [await person(), await person(), await person()];
    await buys(withPass, at(pass.id));
    await buys(both, at(pass.id));
    await buys(both, at(ids[1]));
    await buys(onThird, at(ids[2]));

    expect(await move(ids[1], { startsAt: starts[2] })).toMatchObject({
      http: 422,
      code: 'series.same_start',
    });
    expect(await move(pass.id, { startsAt: starts[1] })).toMatchObject({
      http: 422,
      code: 'series.pass_cannot_move',
    });
    // Two at once onto the same free evening
    const free = inDays(60);
    const both60 = await Promise.all([
      move(ids[1], { startsAt: free }),
      move(ids[0], { startsAt: free }),
    ]);
    expect(both60.map(({ http, code }) => code ?? http).toSorted()).toEqual([
      200,
      'series.same_start',
    ]);
    expect((await move(ids[1], { startsAt: inDays(61) })).http).toBe(200);

    const series = (await store.t.http.inject({ url: shop(`/series/${first.id}`) })).json<
      Json<SeriesDates>
    >();
    expect(series.dates).toHaveLength(3);
    expect(series.dates.find(({ id }) => id === ids[2])).toMatchObject({ startsAt: starts[2] });
    expect(new Set(await told(ids[1]))).toEqual(new Set([withPass.email, both.email]));
    expect(await told(ids[2])).toEqual([]);
    const moves = (await audited(ids[1])).length;
    // One mail for each person and move, also for somebody with a pass and a ticket
    expect(await told(ids[1])).toHaveLength(2 * moves);
  });

  it('tells whoever was still paying for a pass which of its dates have changed meanwhile', async () => {
    const {
      pass,
      ids: [one, two, three],
      at,
    } = await seriesOnSale();
    const forAll = at(pass.id);
    const [slow, late] = [await person(), await person()];
    // Before they chose, so it is what they saw
    await move(one, { startsAt: inDays(41) });
    const held = await holdBy(slow, forAll);
    await move(two, { startsAt: inDays(48) });
    await move(two, { startsAt: inDays(49) });
    await cancel(three);
    await pays(slow, held);
    await buys(late, forAll);
    const mails = await ownerQuery<{ kind: string; event_id: string; email: string }>(
      `select kind, event_id, email from mail_queue join "user" on "user".id = user_id where event_id = any($1) order by kind`,
      [[one, two, three, pass.id]],
    );
    expect(mails).toEqual([
      { kind: 'holder.date_cancelled', event_id: three, email: slow.email },
      { kind: 'holder.moved', event_id: two, email: slow.email },
    ]);
  });

  describe('with tickets in batches', () => {
    const early = (endsAt: string) => ({ name: 'Early bird', priceMinor: 50_000, endsAt });
    const second = (more: object) => ({ name: 'Second release', priceMinor: 70_000, ...more });
    const last = (more: object = {}) => ({ name: 'Regular', priceMinor: 99_900, ...more });
    const batchesOf = async (id: string) =>
      (await read(id)).ticketTypes[0]!.batches.map(({ name, opensAt, endsAt }) => [
        name,
        opensAt,
        endsAt,
      ]);
    const holdRefused = async (event: PublishedEvent) =>
      (
        await (
          await person()
        ).client.request('POST', shop(`/events/${event.event.id}/holds`), {
          body: { generalAdmission: [{ sectionId: floorOf(event), quantity: 1 }] },
        })
      ).json<{ code?: string }>().code;
    const change = async (id: string, batches: object[]) => {
      const answer = await organizer.api('PUT', `/v1/events/${id}/batches`, {
        ticketType: 'Floor',
        batches,
      });
      return answer.json<{ code?: string }>().code ?? answer.statusCode;
    };

    it('leaves their times as they were announced, whether it is later or a little earlier', async () => {
      const { id } = (
        await club({ salesEndAt: inDays(19) }, 99_900, [
          early(inDays(5)),
          second({ opensAt: inDays(6), endsAt: inDays(8) }),
        ])
      ).event;
      const before = await batchesOf(id);
      for (const day of [40, 12]) {
        expect((await move(id, { startsAt: inDays(day) })).http).toBe(200);
        expect(await batchesOf(id)).toEqual(before);
      }
    });

    it('is refused when one could never open after it, says which, and works once that one is changed', async () => {
      const [opensAt, endsAt] = [inDays(10), inDays(5)];
      const event = await club({ salesEndAt: inDays(19) }, 99_900, [
        early(endsAt),
        second({ opensAt, endsAt: inDays(15) }),
      ]);
      const { id } = event.event;
      const buyer = await person();
      await buys(buyer, event);
      const before = await read(id);
      // Sales would end on day 9, and the second one opens on day 10
      const answer = await organizer.owner.request('PUT', `/v1/events/${id}/date`, {
        body: { startsAt: inDays(10) },
      });
      expect([answer.statusCode, answer.json()]).toMatchObject([
        422,
        {
          code: 'batch.cannot_follow',
          message: expect.stringContaining('"Second release" of "Floor"'),
          details: { batch: 'Second release', ticketType: 'Floor', isPass: false },
        },
      ]);
      expect(await read(id)).toEqual(before);
      expect(await told(id)).toEqual([]);

      expect(
        await change(id, [
          early(endsAt),
          second({ opensAt: inDays(6), endsAt: inDays(8) }),
          last(),
        ]),
      ).toBe(200);
      expect((await move(id, { startsAt: inDays(10) })).http).toBe(200);
      expect(await told(id)).toEqual([buyer.email]);
    });

    it('does not ask for what nobody can change: one that is on sale goes on until sales end, and its end and those behind it can still be changed', async () => {
      const [endsAt, opensAt] = [inDays(15), inDays(3)];
      const { id } = (await club({}, 99_900, [early(endsAt)])).event;
      expect((await move(id, { startsAt: inDays(8) })).http).toBe(200);
      expect(await batchesOf(id)).toEqual([
        ['Early bird', null, endsAt],
        ['Regular', null, null],
      ]);
      expect(await change(id, [early(endsAt), last({ opensAt })])).toBe(200);
      expect(await change(id, [early(endsAt), last({ opensAt: inDays(9) })])).toBe(
        'batch.after_sales',
      );
      expect(await change(id, [early(inDays(7)), last()])).toBe(200);
    });

    it('counts one as open whose turn came because the one before it is sold out', async () => {
      const event = await club({}, 99_900, [
        { name: 'Early bird', priceMinor: 50_000, quantity: 1 },
        second({ endsAt: inDays(15) }),
      ]);
      const { id } = event.event;
      expect(await move(id, { startsAt: inDays(8) })).toMatchObject({
        http: 422,
        code: 'batch.cannot_follow',
      });
      await soldAtTheDoor(event);
      expect((await move(id, { startsAt: inDays(8) })).http).toBe(200);
    });

    it('asks for one that the door has touched before it opened, and its times can still change', async () => {
      for (const isSold of [false, true]) {
        const ends = inDays(5);
        const event = await club({}, 99_900, [
          early(ends),
          second({ opensAt: inDays(10), quantity: 5 }),
        ]);
        const { id } = event.event;
        store.t.clock.advance(6 * DAY);
        const { id: holdId, totalMinor } = (
          await organizer.api('POST', `/v1/events/${id}/holds`, {
            generalAdmission: [{ sectionId: floorOf(event), quantity: 1 }],
          })
        ).json<{ id: string; totalMinor: number }>();
        expect(totalMinor).toBe(70_000);
        expect(
          (
            await organizer.api(
              isSold ? 'POST' : 'DELETE',
              `/v1/holds/${holdId}${isSold ? '/confirm' : ''}`,
            )
          ).statusCode,
        ).toBeLessThan(300);

        const toDay = inDays(3);
        expect(await move(id, { startsAt: toDay })).toMatchObject({
          http: 422,
          code: 'batch.cannot_follow',
          body: { details: { batch: 'Second release' } },
        });
        const next = (await store.t.http.inject({ url: store.store }))
          .json<Json<StoreHome>>()
          .events.find((one) => one.id === id)!;
        expect(Date.parse(next.nextTicketsAt!)).toBeLessThan(Date.parse(next.startsAt));
        expect(
          await change(id, [early(ends), second({ opensAt: inDays(1), quantity: 5 }), last()]),
        ).toBe(200);
        expect((await move(id, { startsAt: toDay })).http).toBe(200);
        store.t.clock.advance(1.5 * DAY);
        expect(await holdRefused(event)).toBeUndefined();
      }
    });

    it('asks for one that the door has emptied too, whose tickets may come back', async () => {
      const ends = inDays(5);
      const event = await club({}, 99_900, [
        early(ends),
        second({ opensAt: inDays(10), quantity: 1 }),
      ]);
      const { id } = event.event;
      store.t.clock.advance(6 * DAY);
      await organizer.api('POST', `/v1/events/${id}/holds`, {
        generalAdmission: [{ sectionId: floorOf(event), quantity: 1 }],
      });
      expect(await move(id, { startsAt: inDays(3) })).toMatchObject({
        code: 'batch.cannot_follow',
      });
      expect(await change(id, [early(ends), second({ quantity: 1 }), last()])).toBe(200);
      expect((await move(id, { startsAt: inDays(3) })).http).toBe(200);
    });

    it('leaves them open to change while online sales are over, so that a later date can open them again', async () => {
      const event = await club({ salesEndAt: inDays(17) }, 99_900, [
        early(inDays(5)),
        second({ endsAt: inDays(15) }),
      ]);
      const { id } = event.event;
      store.t.clock.advance(4 * DAY);
      const [ends] = await batchesOf(id);
      expect((await move(id, { startsAt: inDays(2) })).http).toBe(200);
      expect(await holdRefused(event)).toBe('hold.sales_ended');
      expect(await move(id, { startsAt: inDays(9) })).toMatchObject({
        code: 'batch.cannot_follow',
      });
      expect(await change(id, [early(ends![2]!), second({ endsAt: inDays(4) }), last()])).toBe(200);
      expect((await move(id, { startsAt: inDays(9) })).http).toBe(200);
      expect(await holdRefused(event)).toBeUndefined();
    });

    it('is not held up by them when online sales are over by the new date', async () => {
      const event = await club({ salesEndAt: inDays(10) }, 99_900, [
        early(inDays(5)),
        second({ opensAt: inDays(6), endsAt: inDays(8) }),
      ]);
      expect((await move(event.event.id, { startsAt: inDays(9) })).http).toBe(200);
      expect(await holdRefused(event)).toBe('hold.sales_ended');
      // After the early bird, and before the second one was to open: nobody is told to come back for it
      store.t.clock.advance(5.5 * DAY);
      const { events } = (await store.t.http.inject({ url: store.store })).json<Json<StoreHome>>();
      expect(events.find(({ id }) => id === event.event.id)).toMatchObject({
        status: 'closed',
        nextTicketsAt: null,
      });
    });

    it('never ends up with one that cannot open when somebody changes them in the same moment', async () => {
      const ends = inDays(5);
      for (let round = 0; round < 3; round++) {
        const { id } = (await club({}, 99_900, [early(ends)])).event;
        const [moved, changed] = await Promise.all([
          move(id, { startsAt: inDays(8) }),
          change(id, [early(ends), last({ opensAt: inDays(15) })]),
        ]);
        expect([
          ['batch.after_sales', undefined],
          [200, 'batch.cannot_follow'],
        ]).toContainEqual([changed, moved.code]);
      }
    });

    it('of a pass has to follow too, and says that it is the pass', async () => {
      const [ends, opensAt] = [inDays(20), inDays(35)];
      const batches = [{ name: 'Early bird', priceMinor: 50_000, endsAt: ends }, last({ opensAt })];
      const {
        pass,
        ids: [first],
        starts,
      } = await seriesOnSale(99_900, {}, batches);
      const answer = await organizer.owner.request('PUT', `/v1/events/${first}/date`, {
        body: { startsAt: inDays(30) },
      });
      expect([answer.statusCode, answer.json()]).toMatchObject([
        422,
        {
          code: 'batch.cannot_follow',
          message: expect.stringContaining('of the pass for all dates'),
          details: { batch: 'Regular', isPass: true },
        },
      ]);
      expect([(await read(first)).startsAt, (await read(pass.id)).startsAt]).toEqual([
        starts[0],
        starts[0],
      ]);
      expect(await change(pass.id, [batches[0]!, last({ opensAt: inDays(25) })])).toBe(200);
      expect((await move(first, { startsAt: inDays(30) })).http).toBe(200);
      expect((await read(pass.id)).startsAt).not.toBe(starts[0]);
    });

    it('nor can somebody say an earlier end, with which sales would be over before the last of them', async () => {
      const endsAt = inDays(20.125);
      const { id } = (
        await club({ endsAt, endIsGuess: true, salesEndAt: endsAt }, 99_900, [
          early(inDays(5)),
          second({ endsAt: inDays(20.1) }),
        ])
      ).event;
      const say = async (endsAt: string) => {
        const answer = await organizer.api('PUT', `/v1/events/${id}/end`, { endsAt });
        return answer.json<{ code?: string }>().code ?? answer.statusCode;
      };
      expect(await say(inDays(20.05))).toBe('batch.cannot_follow');
      expect(await say(inDays(20.12))).toBe(200);
    });
  });

  describe('beyond the pass of its series', () => {
    const upcoming = async (id: string) =>
      (await organizer.api('GET', '/v1/payouts'))
        .json<Json<PayoutsView>>()
        .upcoming.find(({ event }) => event.id === id);

    it('takes the end of the pass along, so that it is paid out, shown and let in until its last date is over', async () => {
      const {
        pass,
        ids: [, , last],
        at,
        starts,
      } = await seriesOnSale();
      const buyer = await person();
      await buys(buyer, at(pass.id), 1, 'razorpay');
      expect(await upcoming(pass.id)).toMatchObject({
        payableAt: new Date(Date.parse(starts[2]) + 2 * DAY * 1000).toISOString(),
      });

      const [startsAt, endsAt] = [inDays(70), inDays(70.125)];
      expect((await move(last, { startsAt, endsAt })).http).toBe(200);
      expect(await read(pass.id)).toMatchObject({ startsAt: starts[0], endsAt });
      expect(await upcoming(pass.id)).toMatchObject({
        payableAt: new Date(Date.parse(endsAt) + 2 * DAY * 1000).toISOString(),
      });
      expect(await audited(pass.id, 'event.pass_followed')).toMatchObject([
        { metadata: { endsAt, endsAtBefore: starts[2] } },
      ]);

      // After the day on which it would have been over. My tickets shows the code until the end of its event
      store.t.clock.advance(60 * DAY);
      const [ticket] = await wallet(buyer);
      expect(ticket).toMatchObject({
        status: 'valid',
        moved: null,
        event: { isPass: true, endsAt },
      });
      expect(
        (await buyer.client.request('GET', shop(`/tickets/${ticket!.id}/codes`))).statusCode,
      ).toBe(200);
      const coming = (await organizer.api('GET', '/v1/events?when=upcoming&limit=100'))
        .json<{ shows: { id: string }[] }>()
        .shows.map(({ id }) => id);
      expect(coming).toContain(pass.id);
    });

    it('takes its start along to an earlier day, and nothing when the date stays within it', async () => {
      const {
        pass,
        ids: [first, second],
        starts,
      } = await seriesOnSale(0, { doorsAt: inDays(39.95) });
      const { doorsAt } = await read(pass.id);
      const earlier = inDays(30);
      expect((await move(first, { startsAt: earlier })).http).toBe(200);
      const by = Date.parse(starts[0]) - Date.parse(earlier);
      expect(await read(pass.id)).toMatchObject({
        startsAt: earlier,
        endsAt: starts[2],
        doorsAt: new Date(Date.parse(doorsAt!) - by).toISOString(),
      });
      await move(second, { startsAt: inDays(50) });
      expect(await read(pass.id)).toMatchObject({ startsAt: earlier, endsAt: starts[2] });
      expect(await audited(pass.id, 'event.pass_followed')).toHaveLength(1);
    });

    it('is refused when the sales of the pass would open after its first date', async () => {
      const {
        pass,
        ids: [first],
        starts,
      } = await seriesOnSale(0, { salesOpenAt: inDays(35) });
      expect(await move(first, { startsAt: inDays(30) })).toMatchObject({
        http: 422,
        code: 'series.pass_cannot_follow',
      });
      expect((await read(first)).startsAt).toBe(starts[0]);
      expect((await read(pass.id)).startsAt).toBe(starts[0]);
    });
  });

  describe('while somebody buys the pass for all dates', () => {
    const changes = async (dates: string[]) =>
      (
        await ownerQuery<{ kind: string; event_id: string; email: string }>(
          `select kind, event_id, email from mail_queue join "user" on "user".id = user_id where event_id = any($1)`,
          [dates],
        )
      )
        .map(({ kind, event_id, email }) => `${email} ${kind} ${event_id}`)
        .toSorted();

    /** The booking stands after it has written that this pass is sold, and before it writes to its buyer about the date that has changed. */
    const halfBooked = async (
      then: (series: Awaited<ReturnType<typeof seriesOnSale>>) => Promise<unknown>,
    ) => {
      const series = await seriesOnSale(0);
      const {
        pass,
        ids: [, two],
        at,
      } = series;
      const buyer = await person();
      const held = await holdBy(buyer, at(pass.id));
      await move(two, { startsAt: inDays(48) });
      await whileLocked('lock table mail_queue in share mode', [], async (waits, letGo) => {
        const claiming = claims(buyer, held);
        await waits(1);
        const changing = then(series);
        await waits(2);
        await letGo();
        expect(await claiming).toEqual(expect.any(String));
        await changing;
      });
      return { ...series, buyer };
    };

    it('neither the move nor the order stands in the way of the other, and the buyer hears of both moves', async () => {
      const {
        ids: [, two],
        buyer,
      } = await halfBooked(async ({ ids }) =>
        expect((await move(ids[1], { startsAt: inDays(49) })).http).toBe(200),
      );
      expect(await told(two)).toEqual([buyer.email, buyer.email]);
    });

    it('nor does a stop by Kataar, which finds this buyer too', async () => {
      const rulings = store.t.app.get(ModerationService);
      const { pass, buyer } = await halfBooked(({ ids }) => {
        // While it lasts, this organizer can put nothing else on sale
        onTestFinished(() => rulings.liftStop(ids[0]));
        return rulings.stopSales(ids[0], 'We are asking the venue.');
      });
      expect(await changes([pass.id])).toEqual([`${buyer.email} holder.stopped ${pass.id}`]);
    });

    it('with one date moved and another cancelled in the middle of a rush, everybody has a pass and hears of each once', async () => {
      const {
        pass,
        ids: [, two, three],
        at,
      } = await seriesOnSale(0);
      const buyers = await Promise.all(Array.from({ length: 16 }, person));
      const holdIds = await Promise.all(buyers.map((buyer) => holdBy(buyer, at(pass.id))));
      const claim = (n: number) => claims(buyers[n]!, holdIds[n]!);
      const [early, late] = [
        [0, 1, 2, 3, 4, 5, 6, 7],
        [8, 9, 10, 11, 12, 13, 14, 15],
      ];
      const [ids, moved, cancelled, more] = await Promise.all([
        Promise.all(early.map(claim)),
        move(two, { startsAt: inDays(48) }),
        cancel(three),
        Promise.all(late.map(claim)),
      ]);
      expect([...ids, ...more].every(Boolean)).toBe(true);
      expect([moved.http, cancelled.statusCode]).toEqual([200, 202]);
      expect(await changes([two, three])).toEqual(
        buyers
          .flatMap(({ email }) => [
            `${email} holder.moved ${two}`,
            `${email} holder.date_cancelled ${three}`,
          ])
          .toSorted(),
      );
    });

    it('is not kept waiting for long: whoever moves or cancels a date is told to try again', async () => {
      const {
        pass,
        ids: [one, two],
      } = await seriesOnSale(0);
      const before = await read(one);
      await whileLocked('select 1 from events where id = $1 for key share', [pass.id], async () => {
        expect(await move(one, { startsAt: inDays(48) })).toMatchObject({
          http: 409,
          code: 'busy.retry',
        });
        expect((await cancel(two)).json()).toMatchObject({ statusCode: 409, code: 'busy.retry' });
      });
      expect(await read(one)).toEqual(before);
      expect((await read(two)).cancelledAt).toBeNull();
      expect((await cancel(two)).statusCode).toBe(202);
    });
  });
});
