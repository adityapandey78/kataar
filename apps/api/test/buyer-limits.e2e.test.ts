import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMISSION_HEADER, importTokenKey, signToken } from '@kataar/shared';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import {
  type Checkout,
  HOLD_TTL_SECONDS,
  openTestStore,
  type TestStore,
} from '@test/checkout-driver.js';
import { type PublishedEvent, publishedEvent } from '@test/fixtures.js';
import {
  type Client,
  ownerQuery,
  signInWithCode,
  testEnv,
  whileHoldIsHalfway,
} from '@test/support.js';

const HOUR = 3600;
const places = ({ venue }: PublishedEvent, quantity: number) => ({
  generalAdmission: [{ sectionId: venue.sections[1]!.id, quantity }],
});

describe('what one buyer may take of an event', () => {
  let testStore: TestStore;
  let buyer: Client;

  beforeAll(async () => {
    testStore = await openTestStore('limits');
  });
  afterAll(() => testStore.close());
  beforeEach(async () => {
    buyer = await signInWithCode(testStore.t);
  });

  const onSale = (settings: Record<string, unknown>) =>
    publishedEvent(testStore.organizer.api, undefined, settings);
  /** Where a purchase is one request. */
  const free = async (settings: Record<string, unknown>) => {
    const show = await onSale(settings);
    await ownerQuery('update ticket_types set price_minor = 0 where event_id = $1', [
      show.event.id,
    ]);
    return show;
  };
  const place = (by: Client, { event }: PublishedEvent, body: object, headers = {}) =>
    by.request('POST', `${testStore.store}/events/${event.id}/holds`, { body, headers });
  const hold = (by: Client, show: PublishedEvent, quantity = 1) =>
    place(by, show, places(show, quantity));
  const act = (by: Client, holdId: string, what: string, body?: object) =>
    by.request('POST', `${testStore.store}/holds/${holdId}/${what}`, { body });
  const held = async (by: Client, show: PublishedEvent, quantity = 1) => {
    const answer = await hold(by, show, quantity);
    expect(answer.json()).toHaveProperty('id');
    return answer.json<{ id: string }>().id;
  };
  const claim = async (by: Client, show: PublishedEvent, quantity = 1) =>
    expect((await act(by, await held(by, show, quantity), 'claim')).statusCode).toBe(201);
  const openCheckout = async (holdId: string) =>
    (await act(buyer, holdId, 'checkout', { provider: 'razorpay' })).json<Checkout>();
  const pay = (checkout: Checkout) =>
    testStore.driver.deliver(testStore.driver.buyerPays(checkout));
  const ticketsOf = async (by: Client) =>
    (await by.request('GET', `${testStore.store}/tickets`))
      .json<{ tickets: { status: string }[] }>()
      .tickets.filter(({ status }) => status === 'valid').length;
  const firstSeatOf = async ({ event, venue }: PublishedEvent) => {
    const { seats } = (
      await testStore.organizer.api(
        'GET',
        `/v1/events/${event.id}/seats?sectionId=${venue.sections[0]!.id}`,
      )
    ).json<{ seats: { seatId: string }[] }>();
    return { seatIds: [seats[0]!.seatId] };
  };
  /** The refusal of a hold, and how many transactions it cost. */
  const refusal = async (show: PublishedEvent, quantity = 1) => {
    const withTenant = vi.spyOn(testStore.t.app.get(TenantDb), 'withTenant');
    const answer = await hold(buyer, show, quantity);
    const transactions = withTenant.mock.calls.filter(
      ([orgId]) => orgId === testStore.organizer.orgId,
    ).length;
    withTenant.mockRestore();
    return { ...answer.json<object>(), transactions };
  };

  it('is never more than the limit, however many requests come at once', async () => {
    const show = await free({ maxTicketsPerHold: 2, maxTicketsPerPerson: 4 });
    const grab = async () => {
      const answer = await hold(buyer, show, 2);
      const { id, code } = answer.json<{ id?: string; code?: string }>();
      if (id) {
        await act(buyer, id, 'claim');
      }
      return id ? 'held' : code;
    };
    const outcomes = [];
    for (let round = 0; round < 3; round++) {
      outcomes.push(await Promise.all(Array.from({ length: 30 }, grab)));
    }

    expect(await ticketsOf(buyer)).toBe(4);
    expect(outcomes.flat().filter((outcome) => outcome === 'held')).toHaveLength(2);
    expect(new Set(outcomes[2])).toEqual(new Set(['hold.person_limit']));
  });

  it('can be bought in several orders up to the limit, and says how many are left', async () => {
    const show = await free({ maxTicketsPerHold: 3, maxTicketsPerPerson: 4 });
    await claim(buyer, show, 3);
    expect(await refusal(show, 2)).toMatchObject({
      statusCode: 409,
      code: 'hold.person_limit',
      message: 'You can take 1 more ticket for this event.',
      details: { max: 4, left: 1 },
      transactions: 1,
    });
    await claim(buyer, show, 1);
    expect(await refusal(show)).toMatchObject({
      code: 'hold.person_limit',
      message: 'You have 4 tickets for this event, the most for one person.',
      details: { max: 4, left: 0 },
      transactions: 1,
    });
    // Another event is another limit
    expect(
      (await hold(buyer, await free({ maxTicketsPerHold: 3, maxTicketsPerPerson: 4 }), 3))
        .statusCode,
    ).toBe(201);
  });

  it.each([false, true])(
    'keeps to the limit when a purchase overtakes a hold that is halfway (waiting room: %s)',
    async (waitingRoom) => {
      const show = await free({ maxTicketsPerHold: 2, maxTicketsPerPerson: 2, waitingRoom });
      const { user } = (await buyer.request('GET', '/v1/auth/get-session')).json<{
        user: { id: string };
      }>();
      const until = testStore.t.clock.now().getTime() + 60_000;
      const admission = await signToken(await importTokenKey(testEnv().GATE_SECRET), {
        purpose: 'admission',
        eventId: show.event.id,
        buyerId: user.id,
        number: null,
        until,
      });
      const headers = { [ADMISSION_HEADER]: admission };
      const firstSeat = await firstSeatOf(show);

      const overtaken = await whileHoldIsHalfway(
        testStore.t,
        () => place(buyer, show, places(show, 2), headers),
        async () => {
          const { id } = (await place(buyer, show, firstSeat, headers)).json<{ id: string }>();
          expect((await act(buyer, id, 'claim')).statusCode).toBe(201);
        },
      );
      expect(overtaken.json()).toMatchObject({
        statusCode: 409,
        code: 'hold.person_limit',
        details: { max: 2, left: 1 },
      });
      expect(await ticketsOf(buyer)).toBe(1);
    },
  );

  it('grows again when an order is refunded', async () => {
    const show = await onSale({ maxTicketsPerHold: 2, maxTicketsPerPerson: 2 });
    const checkout = await openCheckout(await held(buyer, show, 2));
    await pay(checkout);
    expect(await refusal(show)).toMatchObject({ code: 'hold.person_limit' });
    expect((await testStore.driver.refund(checkout.id)).statusCode).toBeLessThan(300);
    expect((await hold(buyer, show, 2)).statusCode).toBe(201);
  });

  it('does not count tickets whose payment came too late, nor lets it add to them', async () => {
    const show = await onSale({ maxTicketsPerHold: 2, maxTicketsPerPerson: 2 });
    const late = await openCheckout(await held(buyer, show, 2));
    testStore.t.clock.advance(HOLD_TTL_SECONDS + 1);
    const inTime = await openCheckout(await held(buyer, show, 2));
    await pay(late);
    await pay(inTime);
    expect(
      await testStore.driver.settled(late.id, ({ refunds }) => refunds.length === 1),
    ).toMatchObject({ bookingId: null, refunds: [{ reason: 'late_payment' }] });
    expect(await ticketsOf(buyer)).toBe(2);
    expect(await refusal(show)).toMatchObject({
      code: 'hold.person_limit',
      details: { max: 2, left: 0 },
    });
  });

  it('is counted for each buyer alone, and not at the box office or for an API key', async () => {
    const show = await free({ maxTicketsPerHold: 1, maxTicketsPerPerson: 1 });
    await claim(buyer, show);
    await claim(await signInWithCode(testStore.t), show);

    const { api, owner } = testStore.organizer;
    const url = `/v1/events/${show.event.id}/holds`;
    for (const sell of [
      (path: string, body?: object) => api('POST', path, body),
      (path: string, body?: object) => owner.request('POST', path, { body }),
    ]) {
      for (let time = 0; time < 11; time++) {
        expect((await sell(url, places(show, 1))).statusCode).toBe(201);
      }
      for (let time = 0; time < 2; time++) {
        expect(
          (
            await sell(
              `/v1/holds/${(await sell(url, places(show, 1))).json<{ id: string }>().id}/confirm`,
            )
          ).statusCode,
        ).toBe(200);
      }
    }
  });

  it.each([
    ['as long as usual', undefined, 480],
    ['half an hour', 1800, 1800],
  ])(
    'cannot be kept from others by letting hold after hold run out, when one lasts %s',
    async (_words, holdTtlSeconds, lasts) => {
      const show = await free({ holdTtlSeconds });
      for (let time = 0; time < 10; time++) {
        await held(buyer, show);
        testStore.t.clock.advance(lasts + 1);
      }
      expect(await refusal(show)).toMatchObject({ code: 'hold.too_many_unpaid' });
      // Half of the time at most
      testStore.t.clock.advance(9 * lasts);
      expect(await refusal(show)).toMatchObject({ code: 'hold.too_many_unpaid' });
      testStore.t.clock.advance(lasts);
      expect((await hold(buyer, show)).statusCode).toBe(201);
    },
  );

  it('is refused before a seat is looked at, so that asking on does not keep it from others', async () => {
    const show = await free({ maxTicketsPerHold: 1, maxTicketsPerPerson: 1 });
    await claim(buyer, show);
    const firstSeat = await firstSeatOf(show);
    expect((await place(await signInWithCode(testStore.t), show, firstSeat)).statusCode).toBe(201);
    expect((await place(buyer, show, firstSeat)).json()).toMatchObject({
      code: 'hold.person_limit',
    });
  });

  it('cannot be held again and again without buying, until an hour has passed', async () => {
    const show = await free({ holdTtlSeconds: 60 });
    await claim(buyer, show);
    for (let time = 0; time < 10; time++) {
      const id = await held(buyer, show);
      if (time % 2 === 0) {
        testStore.t.clock.advance(61);
      } else {
        await buyer.request('DELETE', `${testStore.store}/holds/${id}`);
      }
    }
    expect(await refusal(show)).toMatchObject({
      statusCode: 409,
      code: 'hold.too_many_unpaid',
      message: 'You have held tickets 10 times without buying. Try again later.',
      transactions: 1,
    });
    expect((await hold(await signInWithCode(testStore.t), show)).statusCode).toBe(201);
    testStore.t.clock.advance(HOUR - 10 * 61);
    expect(await refusal(show)).toMatchObject({ code: 'hold.too_many_unpaid' });
    testStore.t.clock.advance(10 * 61);
    expect((await hold(buyer, show)).statusCode).toBe(201);
  });
});
