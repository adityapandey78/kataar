import { Client as Database } from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import {
  toBuyerPrice,
  EVENT_TYPES,
  type EventCancellation,
  type EventDetails,
  type EventSetup,
  type Json,
  type MyTickets,
  type OrderList,
  type OrderView,
  type RetriedRefunds,
  type SeriesDates,
  type ShowList,
  type ShowSales,
  type StoreHome,
  type TicketView,
} from '@kataar/shared';
import { ModerationService } from '@/modules/catalog/services/moderation.service.js';
import { PaymentProviderError } from '@/modules/payments/providers/payment-provider.js';
import { PaymentProviders } from '@/modules/payments/services/payment-providers.js';
import {
  type Checkout,
  CheckoutDriver,
  eventually,
  HOLD_TTL_SECONDS,
  openTestStore,
  orderRefOf,
  type ProviderName,
  reconcileFor,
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
  pgCode,
  signInWithCode,
} from '@test/support.js';

const HOUR = 3600;
/** For a ticket of ₹999: its price, 3% booking fee and the GST on that. All of it goes back. */
const PAID = 103_436;

/** An order that cannot be written waits a quarter of an hour for its next turn, which is as long as this whole file may take. */
vi.mock('@/common/workflows/until-done.js', async (load) => ({
  ...(await load<object>()),
  RETRY_ROUND_MS: 1_000,
  QUICK_RETRIES: { retriesAllowed: true, maxAttempts: 2, intervalSeconds: 0.1, backoffRate: 1 },
}));

describe('an event that its organizer cancels (e2e)', () => {
  let store: TestStore;
  let organizer: Organizer;
  let driver: CheckoutDriver;

  beforeAll(async () => {
    store = await openTestStore('cancels');
    ({ organizer, driver } = store);
  });
  afterAll(() => store.close());

  const cancel = async (eventId: string, by: Pick<Organizer, 'owner'> = organizer) => {
    const answer = await by.owner.request('POST', `/v1/events/${eventId}/cancel`);
    return {
      http: answer.statusCode,
      code: answer.json<{ code?: string }>().code,
      body: answer.json<Json<EventSetup>>(),
    };
  };
  /** Only the event says that it is off, as in the moment before anything else has happened, or after a crash. */
  const calledOff = (eventId: string, at = store.t.clock.now()) =>
    ownerQuery("update events set status = 'closed', cancelled_at = $2 where id = $1", [
      eventId,
      at,
    ]);
  const reconcile = () => reconcileFor(organizer, store.t);
  const progress = async (eventId: string) =>
    (await organizer.api('GET', `/v1/events/${eventId}/cancellation`)).json<
      Json<EventCancellation>
    >();
  /** Until every order of the event has been taken back and its money has left, or was refused. */
  const refunded = (eventId: string) =>
    eventually(
      () => progress(eventId),
      ({ refunds }) => refunds.underway === 0,
    );
  const audited = (eventId: string, action = 'event.cancelled') =>
    ownerQuery<{ actor_type: string; actor_id: string }>(
      'select actor_type, actor_id from audit_events where org_id = $1 and target_id = $2 and action = $3',
      [organizer.orgId, eventId, action],
    );
  const ordersAudited = async (eventId: string) =>
    (
      await ownerQuery<{ action: string }>(
        "select action from audit_events where action in ('booking.cancelled', 'booking.refunded') and target_id in (select id::text from bookings where event_id = $1)",
        [eventId],
      )
    ).map(({ action }) => action);
  const standing = async (eventId: string) =>
    (
      await ownerQuery('select id from bookings where event_id = $1 and cancelled_at is null', [
        eventId,
      ])
    ).length;
  /** Of every account, over all orders of one event. */
  const ledgerOf = async (eventId: string) => {
    const rows = await ownerQuery<{ account: string; balance: string }>(
      `select line.account, sum(line.amount_minor) as balance from ledger_lines line join journal_entries entry on entry.id = line.entry_id
       where entry.reference_id in (select c.id from checkouts c join holds h on h.id = c.hold_id where h.event_id = $1
         union all select r.id from refunds r join checkouts c on c.id = r.checkout_id join holds h on h.id = c.hold_id where h.event_id = $1)
       group by line.account`,
      [eventId],
    );
    return Object.fromEntries(rows.map(({ account, balance }) => [account, Number(balance)]));
  };
  const club = (more: Record<string, unknown> = {}, price?: number) =>
    publishedEvent(organizer.api, standingClub(100), more, price);
  const floorOf = ({ venue }: { venue: VenueResponse }) => venue.sections.at(-1)!.id;
  const shop = (path: string) => `${store.store}${path}`;
  const holdBy = async (buyer: Client, event: PublishedEvent, quantity = 1) =>
    buyer.request('POST', shop(`/events/${event.event.id}/holds`), {
      body: { generalAdmission: [{ sectionId: floorOf(event), quantity }] },
    });
  /** A buyer who has begun to pay. */
  const paying = async (event: PublishedEvent, provider: ProviderName = 'stripe', quantity = 1) => {
    const buyer = await signInWithCode(store.t);
    const hold = (await holdBy(buyer, event, quantity)).json<{ id: string }>();
    const checkout = (
      await buyer.request('POST', shop(`/holds/${hold.id}/checkout`), { body: { provider } })
    ).json<Checkout>();
    return { buyer, hold, checkout, pay: () => driver.deliver(driver.buyerPays(checkout)) };
  };
  const sold = async (event: PublishedEvent, provider?: ProviderName, quantity?: number) => {
    const order = await paying(event, provider, quantity);
    await order.pay();
    await driver.settled(order.checkout.id, ({ status }) => status === 'completed');
    return order;
  };
  /** At the box office, for cash. */
  const soldAtTheDoor = async (event: PublishedEvent, quantity = 1) => {
    const hold = (
      await organizer.api('POST', `/v1/events/${event.event.id}/holds`, {
        generalAdmission: [{ sectionId: floorOf(event), quantity }],
      })
    ).json<{ id: string }>();
    expect((await organizer.api('POST', `/v1/holds/${hold.id}/confirm`)).statusCode).toBe(200);
    return hold.id;
  };
  const refundsAtProvider = ({ checkout }: { checkout: Checkout }) =>
    driver
      .paymentIdsOf(orderRefOf(checkout))
      .map((id) => store.fake.refundsOf(id).map(({ amount }) => amount));
  /** Does something while somebody else holds what `lock` takes. `meanwhile` is given a way to wait until the API stands in that queue, `behind` one more. */
  const whileLocked = async (
    lock: string,
    eventId: string,
    meanwhile: (someone: Database, waits: (behind?: 0 | 1) => Promise<void>) => Promise<void>,
  ) => {
    const someone = new Database({ connectionString: inject('ownerDatabaseUrl') });
    await someone.connect();
    const waiting = [
      'pg_backend_pid() = any(pg_blocking_pids(pid))',
      'exists (select 1 from unnest(pg_blocking_pids(pid)) as before where pg_backend_pid() = any(pg_blocking_pids(before)))',
    ];
    const waits = (behind: 0 | 1 = 0) =>
      vi.waitFor(async () => {
        const { rows } = await someone.query(
          `select 1 from pg_stat_activity where application_name = $1 and ${waiting[behind]}`,
          [store.t.connectionName],
        );
        expect(rows).not.toHaveLength(0);
      }, 10_000);
    try {
      await someone.query('begin');
      await someone.query(lock, [eventId]);
      await meanwhile(someone, waits);
      await someone.query('commit');
    } finally {
      await someone.end();
    }
  };

  it('gives everybody all their money back, takes every ticket back, and sells nothing any more', async () => {
    const event = await club();
    const { id } = event.event;
    const byStripe = await sold(event, 'stripe', 2);
    const byRazorpay = await sold(event, 'razorpay');
    const atTheDoor = await soldAtTheDoor(event, 3);
    const [ticket] = (await byStripe.buyer.request('GET', shop('/tickets'))).json<{
      tickets: TicketView[];
    }>().tickets;
    const codes = () => byStripe.buyer.request('GET', shop(`/tickets/${ticket!.id}/codes`));
    expect((await codes()).statusCode).toBe(200);
    expect(await progress(id)).toMatchObject({
      cancelledAt: null,
      people: 2,
      passHolders: 0,
      refunds: { total: 2 },
      outside: { count: 1, totalMinor: 3 * 99_900 },
    });

    const answer = await cancel(id);
    expect(answer).toMatchObject({
      http: 202,
      body: { id, status: 'closed', cancelledAt: expect.any(String) },
    });
    // From that moment, and not from when its money is on the way
    expect((await codes()).json()).toMatchObject({ statusCode: 409, code: 'ticket.cancelled' });
    expect((await holdBy(await signInWithCode(store.t), event)).json()).toMatchObject({
      statusCode: 409,
      code: 'hold.event_not_on_sale',
    });
    expect(
      (
        await organizer.api('POST', `/v1/events/${id}/holds`, {
          generalAdmission: [{ sectionId: floorOf(event), quantity: 1 }],
        })
      ).json(),
    ).toMatchObject({ code: 'hold.event_not_on_sale' });

    await eventually(
      () => standing(id),
      (left) => left === 0,
    );
    await eventually(
      () =>
        [...store.fake.refunds.values()].filter(({ status }) => status === 'pending').length > 0,
    );
    // Razorpay says later that it has sent the money
    const halfway = await eventually(
      () => progress(id),
      ({ refunds }) => refunds.refunded > 0,
    );
    expect(halfway.refunds).toEqual({ total: 2, refunded: 1, underway: 1, refused: 0 });
    for (const refund of store.fake.refunds.values()) {
      if (refund.status === 'pending') {
        await driver.deliver(store.fake.razorpayRefundSettles(refund.id));
      }
    }
    expect(await refunded(id)).toEqual({
      cancelledAt: answer.body.cancelledAt,
      people: 0,
      passHolders: 0,
      passFirst: null,
      refunds: { total: 2, refunded: 2, underway: 0, refused: 0 },
      outside: {
        count: 1,
        totalMinor: 3 * 99_900,
        currency: 'INR',
        orders: [
          {
            id: atTheDoor,
            reference: expect.any(String),
            createdAt: expect.any(String),
            tickets: 3,
            totalMinor: 3 * 99_900,
          },
        ],
      },
    });
    expect([refundsAtProvider(byStripe), refundsAtProvider(byRazorpay)]).toEqual([
      [[2 * PAID]],
      [[PAID]],
    ]);
    const ledger = await ledgerOf(id);
    expect(Object.keys(ledger).length).toBeGreaterThan(2);
    expect(Object.values(ledger).every((balance) => balance === 0)).toBe(true);

    // What the buyer sees
    expect(
      (await byStripe.buyer.request('GET', shop(`/events/${id}`))).json<Json<EventDetails>>(),
    ).toMatchObject({ status: 'closed', cancelled: true, stopped: false });
    const mine = (await byStripe.buyer.request('GET', '/v1/account/tickets')).json<
      Json<MyTickets>
    >();
    expect(mine.tickets.map(({ status, event: its }) => [status, its.cancelled])).toEqual([
      ['cancelled', true],
      ['cancelled', true],
    ]);
    expect(mine.refunds).toMatchObject([
      { status: 'succeeded', amountMinor: 2 * PAID, event: { id, cancelled: true } },
    ]);
    expect(
      (await byStripe.buyer.request('GET', store.store))
        .json<Json<StoreHome>>()
        .events.map((one) => one.id),
    ).not.toContain(id);
    // What the organizer sees
    const { orders } = (await organizer.api('GET', `/v1/orders?eventId=${id}`)).json<
      Json<OrderList>
    >();
    expect(orders.map(({ status, event: its }) => [status, its.cancelled]).toSorted()).toEqual([
      ['cancelled', true],
      ['refunded', true],
      ['refunded', true],
    ]);
    expect(
      (await organizer.api('GET', `/v1/orders?eventId=${id}&status=cancelled`))
        .json<Json<OrderList>>()
        .orders.map((one) => one.id),
    ).toEqual([atTheDoor]);
    expect(
      (await organizer.api('GET', `/v1/orders?eventId=${id}&status=sold`)).json<Json<OrderList>>()
        .orders,
    ).toEqual([]);
    expect(
      (await organizer.api('GET', `/v1/orders/${atTheDoor}`))
        .json<Json<OrderView>>()
        .lines.every(({ cancelled }) => cancelled),
    ).toBe(true);
    const upcoming = (await organizer.api('GET', '/v1/events?when=upcoming&limit=100'))
      .json<Json<ShowList>>()
      .shows.find((one) => one.id === id);
    expect(upcoming).toMatchObject({
      status: 'closed',
      cancelledAt: answer.body.cancelledAt,
      sold: 0,
    });
    expect(
      (await organizer.api('GET', `/v1/events/${id}/sales`)).json<Json<ShowSales>>().money,
    ).toMatchObject({ yoursMinor: 0 });
  });

  it('cancels free tickets, where there is no money to send', async () => {
    const event = await club({}, 0);
    const buyer = await signInWithCode(store.t);
    const { id: holdId } = (await holdBy(buyer, event, 2)).json<{ id: string }>();
    await buyer.request('POST', shop(`/holds/${holdId}/claim`));
    await cancel(event.event.id);
    await eventually(
      () => standing(event.event.id),
      (left) => left === 0,
    );
    expect(await progress(event.event.id)).toMatchObject({
      refunds: { total: 0 },
      outside: { count: 0, orders: [] },
    });
    expect((await organizer.api('GET', `/v1/orders/${holdId}`)).json()).toMatchObject({
      status: 'cancelled',
      totalMinor: 0,
    });
  });

  it('is done once, however often it is asked for, and for good', async () => {
    const event = await club();
    const { id } = event.event;
    const orders = await Promise.all([sold(event), sold(event), sold(event)]);
    const answers = await Promise.all([cancel(id), cancel(id), cancel(id)]);
    expect(answers.map(({ http }) => http)).toEqual([202, 202, 202]);
    expect(new Set(answers.map(({ body }) => body.cancelledAt)).size).toBe(1);
    await refunded(id);
    expect(await cancel(id)).toMatchObject({
      http: 202,
      body: { cancelledAt: answers[0]!.body.cancelledAt },
    });
    expect(await refunded(id)).toMatchObject({ refunds: { total: 3, refunded: 3 } });
    expect(orders.map(refundsAtProvider)).toEqual([[[PAID]], [[PAID]], [[PAID]]]);
    const { user } = (await organizer.owner.request('GET', '/v1/auth/get-session')).json<{
      user: { id: string };
    }>();
    expect(await audited(id)).toEqual([{ actor_type: 'user', actor_id: user.id }]);
    expect(await ordersAudited(id)).toEqual([
      'booking.cancelled',
      'booking.cancelled',
      'booking.cancelled',
    ]);

    for (const path of ['reopen', 'close']) {
      expect((await organizer.api('POST', `/v1/events/${id}/${path}`)).json()).toMatchObject({
        statusCode: 409,
        code: 'event.cancelled',
      });
    }
    // Nor by a server of the version before, which knows nothing of it
    const reopened = await ownerQuery("update events set status = 'on_sale' where id = $1", [
      id,
    ]).catch(pgCode);
    expect(reopened).toBe('23514');
  });

  it('counts a refund that the provider refuses, until somebody has tried it again', async () => {
    const event = await club();
    const { id } = event.event;
    await sold(event);
    store.fake.failNext(400);
    await cancel(id);
    expect((await refunded(id)).refunds).toEqual({
      total: 1,
      refunded: 0,
      underway: 0,
      refused: 1,
    });
    const [refund] = await ownerQuery<{ id: string }>(
      'select r.id from refunds r join checkouts c on c.id = r.checkout_id join holds h on h.id = c.hold_id where h.event_id = $1',
      [id],
    );
    await organizer.api('POST', `/v1/refunds/${refund!.id}/retry`);
    expect(
      (
        await eventually(
          () => progress(id),
          ({ refunds }) => refunds.refunded === 1,
        )
      ).refunds,
    ).toEqual({ total: 1, refunded: 1, underway: 0, refused: 0 });
  });

  it('sends all refused refunds again with one request, each of them once, however often it is asked', async () => {
    const event = await club();
    const { id } = event.event;
    const orders = await Promise.all(Array.from({ length: 12 }, () => sold(event)));
    store.fake.failNext(400, 12);
    await cancel(id);
    expect((await refunded(id)).refunds).toEqual({
      total: 12,
      refunded: 0,
      underway: 0,
      refused: 12,
    });

    const again = (by: Pick<Organizer, 'api'> = organizer) =>
      by.api('POST', `/v1/events/${id}/refunds/retry`);
    expect((await again(await createOrganizer(store.t, 'cancel-stranger'))).statusCode).toBe(404);
    expect(
      (
        await (
          await inviteMember(store.t, organizer, 'event_manager')
        ).request('POST', `/v1/events/${id}/refunds/retry`)
      ).statusCode,
    ).toBe(403);
    const answers = await Promise.all([again(), again()]);
    expect(answers.map(({ statusCode }) => statusCode)).toEqual([202, 202]);
    // The second may have counted when the first was already on its way
    expect(Math.max(...answers.map((answer) => answer.json<RetriedRefunds>().refunds))).toBe(12);
    expect(
      (
        await eventually(
          () => progress(id),
          ({ refunds }) => refunds.refunded === 12,
        )
      ).refunds,
    ).toEqual({ total: 12, refunded: 12, underway: 0, refused: 0 });
    expect(orders.map(refundsAtProvider)).toEqual(orders.map(() => [[PAID]]));
    expect(
      await ownerQuery(
        "select 1 from audit_events where org_id = $1 and action = 'refund.retried' and target_id in (select r.id::text from refunds r join checkouts c on c.id = r.checkout_id join holds h on h.id = c.hold_id where h.event_id = $2)",
        [organizer.orgId, id],
      ),
    ).toHaveLength(12);
    expect(Object.values(await ledgerOf(id)).every((balance) => balance === 0)).toBe(true);
    expect((await again()).json()).toEqual({ refunds: 0 });
  });

  it('leaves alone what was refunded before', async () => {
    const event = await club();
    // Paid when the time was up, which has nothing to do with the cancelling
    const late = await paying(event);
    store.t.clock.advance(HOLD_TTL_SECONDS + 1);
    await late.pay();
    await driver.settled(late.checkout.id, ({ status }) => status === 'refunded');
    const before = await sold(event);
    await driver.refund(before.checkout.id);
    await driver.settled(before.checkout.id, ({ status }) => status === 'refunded');
    await sold(event);
    await cancel(event.event.id);
    expect((await refunded(event.event.id)).refunds).toEqual({
      total: 1,
      refunded: 1,
      underway: 0,
      refused: 0,
    });
    expect(refundsAtProvider(before)).toEqual([[PAID]]);
  });

  describe('while somebody is paying', () => {
    it('gives back what arrives afterwards, and lets nobody begin', async () => {
      const event = await club();
      const { id } = event.event;
      const late = await paying(event);
      const slow = await signInWithCode(store.t);
      const { id: slowHold } = (await holdBy(slow, event)).json<{ id: string }>();
      const atTheDoor = (
        await organizer.api('POST', `/v1/events/${id}/holds`, {
          generalAdmission: [{ sectionId: floorOf(event), quantity: 1 }],
        })
      ).json<{ id: string }>();
      await cancel(id);

      expect(
        (
          await slow.request('POST', shop(`/holds/${slowHold}/checkout`), {
            body: { provider: 'stripe' },
          })
        ).json(),
      ).toMatchObject({ statusCode: 409, code: 'hold.event_cancelled' });
      // Nor go on with what they had begun
      expect(
        (
          await late.buyer.request('POST', shop(`/holds/${late.hold.id}/checkout`), {
            body: { provider: 'stripe' },
          })
        ).json(),
      ).toMatchObject({ code: 'hold.event_cancelled' });
      expect(
        (await organizer.api('POST', `/v1/holds/${atTheDoor.id}/confirm`)).json(),
      ).toMatchObject({ statusCode: 409, code: 'hold.event_cancelled' });
      expect(
        (await late.buyer.request('GET', '/v1/account/tickets')).json<Json<MyTickets>>().holds,
      ).toEqual([]);

      await late.pay();
      const checkout = await driver.settled(
        late.checkout.id,
        ({ status }) => status === 'refunded',
      );
      expect(checkout).toMatchObject({
        status: 'refunded',
        bookingId: null,
        refunds: [{ reason: 'late_payment', status: 'succeeded', amountMinor: PAID }],
      });
      expect(refundsAtProvider(late)).toEqual([[PAID]]);
      expect((await progress(id)).refunds).toEqual({
        total: 1,
        refunded: 1,
        underway: 0,
        refused: 0,
      });
      expect(await standing(id)).toBe(0);
    });

    it('does not wait for a booking that is being written, and takes that one back like the others', async () => {
      const event = await club();
      const { id } = event.event;
      const order = await paying(event);
      let paid: Promise<unknown> = Promise.resolve();
      // It has found the event on, and stands before the places it has to count
      await whileLocked(
        'select 1 from ga_buckets where event_id = $1 for update',
        id,
        async (_someone, waits) => {
          paid = order.pay();
          await waits();
          expect(await cancel(id)).toMatchObject({
            http: 202,
            body: { status: 'closed', cancelledAt: expect.any(String) },
          });
          // The refunds do wait for it, or they would not find it
          await waits(1);
          expect(await standing(id)).toBe(0);
        },
      );
      await paid;
      expect(
        await driver.settled(order.checkout.id, ({ status }) => status === 'refunded'),
      ).toMatchObject({
        bookingId: expect.any(String),
        refunds: [{ reason: 'organizer_request', status: 'succeeded' }],
      });
      expect(refundsAtProvider(order)).toEqual([[PAID]]);
      expect(await standing(id)).toBe(0);
    });

    it('writes no booking once it is off, also when the payment was halfway there', async () => {
      const event = await club();
      const { id } = event.event;
      const order = await paying(event);
      let paid: Promise<unknown> = Promise.resolve();
      await whileLocked(
        'select 1 from events where id = $1 for update',
        id,
        async (someone, waits) => {
          paid = order.pay();
          await waits();
          await someone.query(
            "update events set status = 'closed', cancelled_at = now() where id = $1",
            [id],
          );
        },
      );
      await paid;
      expect(
        await driver.settled(order.checkout.id, ({ status }) => status === 'refunded'),
      ).toMatchObject({
        bookingId: null,
        refunds: [{ reason: 'late_payment', status: 'succeeded' }],
      });
      expect(refundsAtProvider(order)).toEqual([[PAID]]);
      expect(await ownerQuery('select 1 from bookings where event_id = $1', [id])).toEqual([]);
    });

    it('sends the money once to somebody who is refunded by hand at that moment', async () => {
      const event = await club();
      const { id } = event.event;
      const orders = await Promise.all(Array.from({ length: 6 }, () => sold(event)));
      await Promise.all([...orders.map(({ checkout }) => driver.refund(checkout.id)), cancel(id)]);
      await eventually(
        () => Promise.all(orders.map(({ checkout }) => driver.getCheckout(checkout.id))),
        (all) => all.every(({ status }) => status === 'refunded'),
      );
      expect(orders.map(refundsAtProvider)).toEqual(orders.map(() => [[PAID]]));
      expect(await ordersAudited(id)).toHaveLength(6);
      expect(Object.values(await ledgerOf(id)).every((balance) => balance === 0)).toBe(true);
    });

    it('never leaves a ticket or money behind, whichever comes first', async () => {
      const event = await club();
      const { id } = event.event;
      const orders = await Promise.all(Array.from({ length: 10 }, () => paying(event)));
      await Promise.all([
        ...orders.slice(0, 5).map(({ pay }) => pay()),
        cancel(id),
        ...orders.slice(5).map(({ pay }) => pay()),
      ]);
      const done = await eventually(
        () => progress(id),
        ({ refunds }) => refunds.refunded === 10,
      );
      expect(done.refunds).toEqual({ total: 10, refunded: 10, underway: 0, refused: 0 });
      expect(orders.map(refundsAtProvider)).toEqual(orders.map(() => [[PAID]]));
      expect(await standing(id)).toBe(0);
      expect(Object.values(await ledgerOf(id)).every((balance) => balance === 0)).toBe(true);
    });
  });

  it('finds what a server of the version before has sold meanwhile, once a day', async () => {
    const event = await club();
    const { id } = event.event;
    const order = await sold(event);
    const { body } = await cancel(id);
    await refunded(id);
    // As that server leaves it: a booking of an event that is cancelled, and nobody on it any more
    await ownerQuery("update events set status = 'on_sale', cancelled_at = null where id = $1", [
      id,
    ]);
    const later = await sold(event);
    await calledOff(id, new Date(body.cancelledAt!));
    await reconcile();
    expect(
      (
        await eventually(
          () => progress(id),
          ({ refunds }) => refunds.refunded === 2,
        )
      ).refunds,
    ).toEqual({ total: 2, refunded: 2, underway: 0, refused: 0 });
    expect([order, later].map(refundsAtProvider)).toEqual([[[PAID]], [[PAID]]]);
  });

  it('gives back what a crash has left, also on a night when no payment company answers for its payments', async () => {
    const event = await club();
    const { id } = event.event;
    await sold(event);
    await calledOff(id);
    store.fake.listsFail = true;
    const night = reconcile();
    const { refunds } = await eventually(
      () => progress(id),
      ({ refunds: { refunded: back } }) => back === 1,
    );
    store.fake.listsFail = false;
    await night;
    expect(refunds).toEqual({ total: 1, refunded: 1, underway: 0, refused: 0 });
  });

  it('begins again for whoever asks again, when nothing had begun', async () => {
    const event = await club();
    const { id } = event.event;
    await sold(event);
    await calledOff(id);
    expect((await cancel(id)).http).toBe(202);
    expect((await refunded(id)).refunds).toEqual({
      total: 1,
      refunded: 1,
      underway: 0,
      refused: 0,
    });
    expect(await audited(id)).toEqual([]);
  });

  it('takes every ticket back with the event, long before the turn of its order comes', async () => {
    const event = await club();
    const { buyer } = await sold(event);
    const mine = async () =>
      (await buyer.request('GET', shop('/tickets'))).json<{ tickets: TicketView[] }>().tickets;
    const [ticket] = await mine();
    expect(ticket).toMatchObject({ status: 'valid' });
    await calledOff(event.event.id);
    expect(await mine()).toMatchObject([{ status: 'cancelled' }]);
    expect((await buyer.request('GET', shop(`/tickets/${ticket!.id}/codes`))).json()).toMatchObject(
      { statusCode: 409, code: 'ticket.cancelled' },
    );
    expect(await standing(event.event.id)).toBe(1);
  });

  it('does not let one order that cannot be written hold up the others, and comes back to it', async () => {
    const event = await publishedEvent(organizer.api, smallTheatre);
    const { id } = event.event;
    const broken = await sold(event);
    for (let seats = 0; seats < 2; seats++) {
      await driver.deliver(driver.buyerPays((await driver.openCheckout('stripe', event)).checkout));
    }
    // The places on the floor say that nobody has bought one, so this one cannot be taken back
    const [bucket] = await ownerQuery<{ id: string }>(
      'update ga_buckets set sold = 0 where event_id = $1 and sold = 1 returning id',
      [id],
    );
    await calledOff(id);
    const others = { total: 3, refunded: 2, underway: 1, refused: 0 };

    await reconcile();
    expect(
      (
        await eventually(
          () => progress(id),
          ({ refunds: { refunded: back } }) => back === 2,
        )
      ).refunds,
    ).toEqual(others);
    // The daily check goes through them once. There is another one tomorrow
    const runs = () =>
      ownerQuery<{ status: string }>(
        `select status from ${store.t.connectionName}.workflow_status where workflow_uuid like $1`,
        [`refund_event:${id}%`],
      );
    expect(await eventually(runs, ([run]) => run?.status === 'SUCCESS')).toEqual([
      { status: 'SUCCESS' },
    ]);
    expect((await progress(id)).refunds).toEqual(others);

    // The run of the event itself goes on until it is done
    await cancel(id);
    await ownerQuery('update ga_buckets set sold = 1 where id = $1', [bucket!.id]);
    expect((await refunded(id)).refunds).toEqual({
      total: 3,
      refunded: 3,
      underway: 0,
      refused: 0,
    });
    expect(refundsAtProvider(broken)).toEqual([[PAID]]);
    expect(
      await eventually(runs, (all) => all.every(({ status }) => status === 'SUCCESS')),
    ).toHaveLength(2);
  });

  it('gives cash back to nobody, also when a payment for the same tickets was still open', async () => {
    const event = await club();
    const { id } = event.event;
    const order = await paying(event);
    // Two "pay" at once: this one is refused, and the other has opened its payment meanwhile
    const stripe = store.t.app.get(PaymentProviders).find('stripe')!;
    await ownerQuery("update checkouts set status = 'opening' where id = $1", [order.checkout.id]);
    const refused = vi.spyOn(stripe, 'createPayment').mockImplementationOnce(async () => {
      await ownerQuery("update checkouts set status = 'awaiting_payment' where id = $1", [
        order.checkout.id,
      ]);
      throw new PaymentProviderError('stripe', 400, false, 'No');
    });
    expect(
      (
        await order.buyer.request('POST', shop(`/holds/${order.hold.id}/checkout`), {
          body: { provider: 'stripe' },
        })
      ).json(),
    ).toMatchObject({ code: 'payments.provider_refused' });
    refused.mockRestore();
    // So nobody can sell these tickets a second time
    const confirm = () => organizer.api('POST', `/v1/holds/${order.hold.id}/confirm`);
    expect((await confirm()).statusCode).toBe(409);

    // As it was before: such an order may be there already
    await ownerQuery('update holds set checkout_id = null where id = $1', [order.hold.id]);
    expect((await confirm()).statusCode).toBe(200);
    await cancel(id);
    expect(
      await eventually(
        () => standing(id),
        (left) => left === 0,
      ),
    ).toBe(0);
    expect(await progress(id)).toMatchObject({
      refunds: { total: 0 },
      outside: { count: 1, totalMinor: 99_900, orders: [{ id: order.hold.id }] },
    });
  });

  describe('may be cancelled', () => {
    it('by owners and admins, who may also move money, and by nobody else', async () => {
      const { id } = (await club()).event;
      const stranger = await createOrganizer(store.t, 'cancel-stranger');
      expect((await cancel(id, stranger)).http).toBe(404);
      expect((await stranger.api('GET', `/v1/events/${id}/cancellation`)).statusCode).toBe(404);
      expect(
        (await store.t.http.inject({ method: 'POST', url: `/v1/events/${id}/cancel` })).statusCode,
      ).toBe(401);
      // A key that has leaked must not end every event for good
      expect((await organizer.api('POST', `/v1/events/${id}/cancel`)).json()).toMatchObject({
        statusCode: 403,
        code: 'event.cancel_needs_person',
      });
      for (const role of ['event_manager', 'finance', 'support', 'gate_staff'] as const) {
        const member = await inviteMember(store.t, organizer, role);
        expect([
          role,
          (await member.request('POST', `/v1/events/${id}/cancel`)).statusCode,
        ]).toEqual([role, 403]);
        // Whoever may see orders may see how far their refunds are
        expect([
          role,
          (await member.request('GET', `/v1/events/${id}/cancellation`)).statusCode,
        ]).toEqual([role, role === 'gate_staff' ? 403 : 200]);
      }
      expect(await audited(id)).toHaveLength(0);
      const admin = await inviteMember(store.t, organizer, 'admin');
      expect((await admin.request('POST', `/v1/events/${id}/cancel`)).statusCode).toBe(202);
    });

    it('when it is on sale or closed, also stopped by Kataar, but not as a draft and not once it is over', async () => {
      const venue = (
        await organizer.api('POST', '/v1/venues', standingClub(10))
      ).json<VenueResponse>();
      const types = {
        ticketTypes: [
          { name: 'Floor', priceMinor: 0, currency: 'INR', sectionIds: [venue.sections[0]!.id] },
        ],
      };
      const draft = (await organizer.api('POST', '/v1/events', eventFor(venue, types))).json<{
        id: string;
      }>();
      expect(await cancel(draft.id)).toMatchObject({ http: 409, code: 'event.not_published' });

      const closed = await club();
      await organizer.api('POST', `/v1/events/${closed.event.id}/close`);
      expect((await cancel(closed.event.id)).http).toBe(202);

      const stopped = await club();
      await sold(stopped);
      const rulings = store.t.app.get(ModerationService);
      await rulings.stopSales(stopped.event.id, 'We are asking the venue.');
      expect(await cancel(stopped.event.id)).toMatchObject({
        http: 202,
        body: { status: 'closed', stoppedBecause: 'We are asking the venue.' },
      });
      // It was on sale before the stop, and must not be again
      await rulings.liftStop(stopped.event.id);
      expect((await organizer.api('GET', `/v1/events/${stopped.event.id}`)).json()).toMatchObject({
        status: 'closed',
        stoppedBecause: null,
        cancelledAt: expect.any(String),
      });
      await rulings.stopSales(stopped.event.id, 'Once more.');
      await rulings.liftStop(stopped.event.id);
      await rulings.takeOffExplore(stopped.event.id, 'It is off.');
      await rulings.putBackOnExplore(stopped.event.id);
      // Whoever had a ticket heard of the first stop. That it goes ahead, or is stopped once more, is not true
      expect(
        await ownerQuery(
          "select kind from mail_queue where event_id = $1 and kind like 'holder.%'",
          [stopped.event.id],
        ),
      ).toEqual([{ kind: 'holder.stopped' }]);

      const startsAt = new Date(store.t.clock.now().getTime() + HOUR * 1000).toISOString();
      const running = await club({ startsAt });
      const over = await club({ startsAt });
      store.t.clock.advance(12 * HOUR);
      expect((await cancel(running.event.id)).http).toBe(202);
      store.t.clock.advance(2 * HOUR);
      expect(await cancel(over.event.id)).toMatchObject({ http: 409, code: 'event.over' });
    });
  });

  describe('as one date of a series', () => {
    const saturday = (week: number) =>
      new Date(Date.parse('2030-01-05T19:30:00+05:30') + week * 7 * 86_400_000).toISOString();

    /** Its dates and a pass for all of them, on sale. */
    const seriesOf = async (starts: string[], passUntil: string | null = starts.at(-1)!) => {
      const venue = (
        await organizer.api('POST', '/v1/venues', standingClub(100))
      ).json<VenueResponse>();
      const [startsAt, ...more] = starts;
      const sectionId = floorOf({ venue });
      // A pass has places of its own, or the same ones would be sold twice
      const selling = (places: number, about: object) =>
        eventFor(venue, {
          ticketTypes: [
            { name: 'Floor', priceMinor: 99_900, currency: 'INR', sectionIds: [sectionId] },
          ],
          sectionLimits: [{ sectionId, places }],
          startsAt,
          ...about,
        });
      const first = (
        await organizer.api(
          'POST',
          '/v1/events',
          selling(60, { moreDates: more.map((date) => ({ startsAt: date })) }),
        )
      ).json<Json<EventSetup>>();
      await organizer.api('POST', `/v1/events/${first.id}/publish?dates=coming`);
      const made = await organizer.api(
        'POST',
        '/v1/events',
        selling(40, {
          name: 'All Saturdays',
          ...(passUntil && { endsAt: passUntil }),
          passFor: first.id,
        }),
      );
      expect(
        (await organizer.api('POST', `/v1/events/${made.json<{ id: string }>().id}/publish`))
          .statusCode,
      ).toBe(200);
      const found = await ownerQuery<{ id: string; is_pass: boolean }>(
        "select id, is_pass from events where series_id = $1 and status = 'on_sale' order by starts_at",
        [first.id],
      );
      const onSale = (isPass: boolean) =>
        found
          .filter((one) => one.is_pass === isPass)
          .map(({ id }): PublishedEvent => ({
            venue,
            event: { id, status: 'on_sale', ticketTypes: [] },
          }));
      return { venue, first, dates: onSale(false), pass: onSale(true)[0]! };
    };
    const statusOf = async ({ event }: PublishedEvent) =>
      (await organizer.api('GET', `/v1/events/${event.id}`)).json<Json<EventSetup>>().status;

    it('is off alone: the other dates go on selling, the pass stays, and nothing said to all dates reaches it', async () => {
      const {
        first,
        dates,
        pass: forAll,
      } = await seriesOf([saturday(0), saturday(1), saturday(2)]);
      const [one, two, three] = dates as [PublishedEvent, PublishedEvent, PublishedEvent];
      const pass = forAll.event;
      const [, onTwo, onThree, withPass] = await Promise.all([
        sold(one),
        sold(two),
        sold(three),
        sold(forAll),
      ]);
      expect(await progress(two.event.id)).toMatchObject({ people: 1, passHolders: 1 });

      expect((await cancel(two.event.id)).body.cancelledAt).not.toBeNull();
      expect((await refunded(two.event.id)).refunds).toMatchObject({ total: 1, refunded: 1 });
      // Whoever may come on every date hears of it, and once
      await cancel(two.event.id);
      const { user } = (await withPass!.buyer.request('GET', '/v1/auth/get-session')).json<{
        user: { id: string };
      }>();
      expect(
        await ownerQuery(
          "select user_id from mail_queue where event_id = $1 and kind = 'holder.date_cancelled'",
          [two.event.id],
        ),
      ).toEqual([{ user_id: user.id }]);
      expect(refundsAtProvider(onTwo!)).toEqual([[PAID]]);
      expect([refundsAtProvider(onThree!), refundsAtProvider(withPass!)]).toEqual([[[]], [[]]]);
      expect(await Promise.all([one.event.id, three.event.id, pass.id].map(standing))).toEqual([
        1, 1, 1,
      ]);
      expect((await holdBy(await signInWithCode(store.t), three)).statusCode).toBe(201);

      const series = (await store.t.http.inject({ url: shop(`/series/${first.id}`) })).json<
        Json<SeriesDates>
      >();
      expect(series.dates.map(({ status, cancelled }) => [status, cancelled])).toEqual([
        ['on_sale', false],
        ['closed', true],
        ['on_sale', false],
      ]);
      expect(series.passes).toMatchObject([{ id: pass.id, cancelled: false }]);
      const card = (await store.t.http.inject({ url: store.store }))
        .json<Json<StoreHome>>()
        .events.find((event) => event.series?.id === first.id);
      expect(card).toMatchObject({ id: one.event.id, series: { dates: 1 } });

      await organizer.api('POST', `/v1/events/${one.event.id}/close?dates=coming`);
      expect(
        (await organizer.api('POST', `/v1/events/${one.event.id}/reopen?dates=coming`)).statusCode,
      ).toBe(200);
      const changed = await organizer.api(
        'PUT',
        `/v1/events/${one.event.id}/description?dates=coming`,
        { description: 'Bring a torch.' },
      );
      expect(changed.statusCode).toBe(200);
      const after = await ownerQuery<{ status: string; description: string | null }>(
        'select status, description from events where series_id = $1 and not is_pass order by starts_at',
        [first.id],
      );
      expect(after).toEqual([
        { status: 'on_sale', description: 'Bring a torch.' },
        { status: 'closed', description: null },
        { status: 'on_sale', description: 'Bring a torch.' },
      ]);

      // One more on the same evening, made like the one that is off
      const again = await organizer.api('POST', `/v1/events/${two.event.id}/dates`, {
        dates: [{ startsAt: saturday(1) }],
      });
      expect(again.statusCode).toBe(201);
      const [{ id: added }] = again.json<{ added: [{ id: string }] }>().added;
      expect((await organizer.api('GET', `/v1/events/${added}`)).json()).toMatchObject({
        status: 'draft',
        cancelledAt: null,
      });
    });

    it('is not the last one to go while the pass for all of them is still paid for', async () => {
      const { first, dates, pass } = await seriesOf([saturday(0), saturday(1)]);
      const [one, two] = dates as [PublishedEvent, PublishedEvent];
      const [onTwo, withPass] = await Promise.all([sold(two), sold(pass)]);
      expect((await progress(two.event.id)).passFirst).toBeNull();
      expect((await cancel(one.event.id)).http).toBe(202);
      expect((await progress(two.event.id)).passFirst).toBe(pass.event.id);
      expect(await cancel(two.event.id)).toMatchObject({
        http: 409,
        code: 'series.cancel_pass_first',
        body: { details: { passId: pass.event.id } },
      });
      // Refused means that nothing has changed
      expect([await statusOf(two), refundsAtProvider(onTwo), await audited(two.event.id)]).toEqual([
        'on_sale',
        [[]],
        [],
      ]);

      expect((await cancel(pass.event.id)).http).toBe(202);
      await refunded(pass.event.id);
      expect(refundsAtProvider(withPass)).toEqual([[PAID]]);
      // And nobody reads the price of a pass that is off
      expect(
        (await store.t.http.inject({ url: shop(`/series/${first.id}`) })).json<Json<SeriesDates>>(),
      ).toMatchObject({ dates: [{ cancelled: true }, { cancelled: false }], passes: [] });
      expect((await cancel(two.event.id)).http).toBe(202);
      expect((await refunded(two.event.id)).refunds).toMatchObject({ total: 1, refunded: 1 });
    });

    it('is not that either when the last two are cancelled at the same moment', async () => {
      const all = await Promise.all([0, 1, 2].map(() => seriesOf([saturday(0), saturday(1)])));
      const answers = await Promise.all(
        all.map(({ dates }) => Promise.all(dates.map(({ event }) => cancel(event.id)))),
      );
      expect(answers.map((both) => both.map(({ http, code }) => code ?? http).toSorted())).toEqual(
        all.map(() => [202, 'series.cancel_pass_first']),
      );
      const left = await Promise.all(all.map(({ dates }) => Promise.all(dates.map(statusOf))));
      expect(left.map((both) => both.toSorted())).toEqual(all.map(() => ['closed', 'on_sale']));
    });

    it('leaves a pass that can be cancelled, also one without an end of its own', async () => {
      const inHours = (hours: number) =>
        new Date(store.t.clock.now().getTime() + hours * HOUR * 1000).toISOString();
      const { dates, pass } = await seriesOf([inHours(1), inHours(48)], null);
      const [one, two] = dates as [PublishedEvent, PublishedEvent];
      await cancel(one.event.id);
      store.t.clock.advance(14 * HOUR);
      expect((await cancel(two.event.id)).code).toBe('series.cancel_pass_first');
      expect((await cancel(pass.event.id)).http).toBe(202);
      expect((await cancel(two.event.id)).http).toBe(202);
    });
  });

  it('cannot be changed any more', async () => {
    const { id } = (await club()).event;
    await cancel(id);
    const changes = {
      description: { description: 'New words' },
      poster: { pictureId: null },
      explore: { onExplore: false },
      type: { type: EVENT_TYPES[0] },
      rules: { minAge: 18, languages: [], terms: null },
      end: { endsAt: '2030-01-15T18:30:00.000Z' },
      opening: { salesOpenAt: null, waitingRoom: false },
      people: { performers: [{ name: 'Somebody else' }], sponsors: [] },
      visit: { forChildren: true },
      video: { videoId: null, words: null },
      batches: { ticketType: 'Floor', batches: [{ name: 'Regular', priceMinor: 99_900 }] },
    };
    for (const [what, body] of Object.entries(changes)) {
      expect([
        what,
        (await organizer.api('PUT', `/v1/events/${id}/${what}`, body)).json<{ code: string }>()
          .code,
      ]).toEqual([what, 'event.cancelled']);
    }
  });

  it('has no prices to come and no next opening, although its batches would', async () => {
    const inDays = (days: number) =>
      new Date(store.t.clock.now().getTime() + days * 24 * HOUR * 1000).toISOString();
    const batches = [
      { name: 'Early bird', priceMinor: 50_000, quantity: 1 },
      { name: 'Regular', priceMinor: 99_900, opensAt: inDays(2) },
    ];
    const { venue } = await club();
    const made = await organizer.api('POST', '/v1/events', {
      venueId: venue.id,
      name: 'In batches',
      startsAt: inDays(9),
      ticketTypes: [
        {
          name: 'Floor',
          priceMinor: 99_900,
          currency: 'INR',
          sectionIds: [venue.sections[0]!.id],
          batches,
        },
      ],
    });
    const { id } = made.json<{ id: string }>();
    await organizer.api('POST', `/v1/events/${id}/publish`);
    await organizer.api('POST', `/v1/events/${id}/holds`, {
      generalAdmission: [{ sectionId: venue.sections[0]!.id, quantity: 1 }],
    });
    const page = async () =>
      (await store.t.http.inject({ url: `${store.store}/events/${id}` })).json<
        Json<EventDetails>
      >();
    expect(await page()).toMatchObject({
      nextTicketsAt: batches[1]!.opensAt,
      batches: [{ name: 'Early bird', soldOut: true }, { name: 'Regular' }],
    });
    expect((await cancel(id)).http).toBe(202);
    expect(await page()).toMatchObject({
      cancelled: true,
      nextTicketsAt: null,
      batches: [],
      sections: [toBuyerPrice(99_900)],
    });
  });

  it('lets holds of a cancelled event run out like any other', async () => {
    const event = await club();
    const { id } = event.event;
    await paying(event);
    await cancel(id);
    store.t.clock.advance(HOLD_TTL_SECONDS + 1);
    expect(
      (await organizer.api('GET', `/v1/events/${id}/sales`)).json<Json<ShowSales>>().show,
    ).toMatchObject({ held: 0, sold: 0 });
  });
});
