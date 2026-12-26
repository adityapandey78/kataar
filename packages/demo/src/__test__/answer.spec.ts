import { describe, expect, it } from 'vitest';
import {
  type CheckoutView,
  type Discovery,
  type EventDetails,
  type HoldView,
  type Json,
  type MoneyView,
  type MyTickets,
  type OrderList,
  type OrderView,
  type SeatMap,
  type Shelves,
  type ShowList,
  type Suggestions,
  type TicketCodes,
} from '@kataar/shared';
import { answer, SIDE, type Side, SIDE_COOKIE } from '../index.ts';
import { RECORDED_AT } from '../recording.ts';

const HOUR_MS = 3_600_000;
const STORE = '/v1/store/rang-bhavan';

/** A browser: it sends back the cookies it got. */
class Visitor {
  private readonly cookies = new Map<string, string>();
  now: Date;

  constructor(side: Side | null = null, now = new Date(RECORDED_AT.getTime() + HOUR_MS)) {
    this.now = now;
    if (side) {
      this.cookies.set(SIDE_COOKIE, side);
    }
  }

  async send(method: string, path: string, body?: object): Promise<Response> {
    const response = await answer(
      new Request(`https://demo.test${path}`, {
        method,
        headers: { cookie: [...this.cookies].map((pair) => pair.join('=')).join('; ') },
        body: body && JSON.stringify(body),
      }),
      this.now,
    );
    for (const cookie of response.headers.getSetCookie()) {
      const [, name = '', value = ''] = /^([^=]+)=([^;]*)/.exec(cookie) ?? [];
      this.cookies.set(name, value);
    }
    return response;
  }

  async get<T>(path: string): Promise<T> {
    const response = await this.send('GET', path);
    if (!response.ok) {
      throw new Error(`${path} answered ${response.status}`);
    }
    return (await response.json()) as T;
  }
}

const buyer = () => new Visitor(SIDE.BUYER);
const organizer = () => new Visitor(SIDE.ORGANIZER);

const eventNamed = async (visitor: Visitor, name: string) => {
  const { events } = await visitor.get<Json<Discovery>>(
    `/v1/discover?q=${encodeURIComponent(name)}`,
  );
  const event = events.find((found) => found.name === name);
  if (!event) {
    throw new Error(`${name} is not on Explore`);
  }
  return event;
};

/** The ids of the first free seats that a buyer could press. */
const freeSeats = async (visitor: Visitor, eventId: string, count: number): Promise<string[]> => {
  const { sections } = await visitor.get<Json<SeatMap>>(`${STORE}/events/${eventId}/seatmap`);
  const { seatIds } = await visitor.get<{ firstIndex: number; seatIds: string[] }>(
    `${STORE}/events/${eventId}/sections/${sections.at(-1)!.id}/seats`,
  );
  const free: string[] = [];
  for (const id of seatIds) {
    const held = await new Visitor(SIDE.BUYER, visitor.now).send(
      'POST',
      `${STORE}/events/${eventId}/holds`,
      { seatIds: [id] },
    );
    if (held.ok) {
      free.push(id);
    }
    if (free.length === count) {
      return free;
    }
  }
  return free;
};

describe('Explore', () => {
  it('lists the soonest first, in pages without an event twice', async () => {
    const visitor = buyer();
    const seen = new Set<string>();
    let cursor: string | null = '0';
    let total = 0;
    while (cursor !== null) {
      const page: Json<Discovery> = await visitor.get(`/v1/discover?limit=100&cursor=${cursor}`);
      page.events.forEach(({ id }) => seen.add(id));
      total ||= page.counts?.total ?? 0;
      cursor = page.nextCursor;
    }
    expect(total).toBeGreaterThan(500);
    expect(seen.size).toBe(total);
  });

  it('counts what a press on a choice then shows', async () => {
    const { counts } = await buyer().get<Json<Discovery>>('/v1/discover?city=Pune');
    const { category, events } = counts!.categories[0]!;
    const chosen = await buyer().get<Json<Discovery>>(
      `/v1/discover?city=Pune&category=${category}`,
    );
    expect(chosen.counts!.total).toBe(events);
    expect(events).toBeGreaterThan(5);
  });

  it('finds a kind, a city and a price that somebody asks for', async () => {
    const found = await buyer().get<Json<Discovery>>(
      '/v1/discover?q=comedy%20mumbai&maxPriceMinor=50000&limit=100',
    );
    expect(found.events.length).toBeGreaterThan(0);
    for (const { venue, cheapest } of found.events) {
      expect(venue.city).toBe('Mumbai');
      expect(cheapest.priceMinor).toBeLessThanOrEqual(50_000);
    }
  });

  it('fills every shelf for all of India, and no event stands on two', async () => {
    const shelves = await buyer().get<Json<Shelves>>('/v1/discover/shelves');
    const { weekend, picked, affordable, forChildren, nextWeekend, fresh, festivals, outdoors } =
      shelves;
    const lists = [
      weekend!.days.flatMap(({ events }) => events),
      picked,
      affordable,
      forChildren,
      nextWeekend,
      fresh,
      festivals,
      outdoors,
    ];
    for (const list of lists) {
      expect(list.length).toBeGreaterThanOrEqual(4);
    }
    const ids = lists.flat().map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('names a language in a city that has one', async () => {
    const { inLanguage } = await buyer().get<Json<Shelves>>('/v1/discover/shelves?city=Mumbai');
    expect(inLanguage?.language).toBe('mr');
  });

  it('suggests while somebody types', async () => {
    const { cities, kinds, events } = await buyer().get<Json<Suggestions>>(
      '/v1/discover/suggestions?q=mum',
    );
    expect(cities[0]?.name).toBe('Mumbai');
    expect(kinds.length + events.length).toBeGreaterThan(0);
  });

  it.each([1, 5, 30])(
    'has something on each shelf also %i weeks after the recording',
    async (weeks) => {
      const later = new Date(RECORDED_AT.getTime() + weeks * 7 * 24 * HOUR_MS + HOUR_MS);
      const { weekend, affordable } = await new Visitor(null, later).get<Json<Shelves>>(
        '/v1/discover/shelves',
      );
      expect(weekend!.days[0]!.events.length).toBeGreaterThan(0);
      expect(affordable.length).toBeGreaterThanOrEqual(4);
      const { events } = await new Visitor(null, later).get<Json<Discovery>>(
        '/v1/discover?limit=5',
      );
      expect(events.every(({ endsAt, startsAt }) => new Date(endsAt ?? startsAt) > later)).toBe(
        true,
      );
    },
  );
});

describe('buying', () => {
  it('goes from the seat to the ticket and its code', async () => {
    const visitor = buyer();
    const { id } = await eventNamed(visitor, 'One Night, No Encore');
    const seatIds = await freeSeats(visitor, id, 2);
    const held = await visitor.send('POST', `${STORE}/events/${id}/holds`, { seatIds });
    expect(held.status).toBe(200);
    const hold = (await held.json()) as Json<HoldView>;
    expect(hold).toMatchObject({ status: 'active', eventId: id, seatIds });
    expect(hold.seats).toHaveLength(2);

    const checkout = (await (
      await visitor.send('POST', `${STORE}/holds/${hold.id}/checkout`)
    ).json()) as Json<CheckoutView>;
    expect(checkout).toMatchObject({ status: 'awaiting_payment', holdId: hold.id });
    expect(checkout.amountMinor).toBe(hold.totalMinor + hold.bookingFeeMinor);

    await visitor.send('POST', `/v1/pay/${checkout.clientParams!.orderId}`);
    const paid = await visitor.get<Json<CheckoutView>>(`${STORE}/checkouts/${checkout.id}`);
    expect(paid.status).toBe('completed');

    const { tickets } = await visitor.get<Json<MyTickets>>('/v1/account/tickets');
    const mine = tickets.filter(({ bookingId }) => bookingId === paid.bookingId);
    expect(mine.map(({ seat }) => seat)).toEqual(
      hold.seats.map(({ row, number }) => ({ row, number })),
    );
    const { codes } = await visitor.get<Json<TicketCodes>>(`${STORE}/tickets/${mine[0]!.id}/codes`);
    expect(codes.length).toBeGreaterThan(5);
    expect(codes[0]!.code).toContain('not a real ticket');
  });

  it('refuses a seat that is taken, more than one order may have, and what is not in the hall', async () => {
    const visitor = buyer();
    const { id } = await eventNamed(visitor, 'One Night, No Encore');
    const details = await visitor.get<Json<EventDetails>>(`${STORE}/events/${id}`);
    const seatIds = await freeSeats(visitor, id, details.maxTicketsPerHold + 1);
    const hold = (body: object) => visitor.send('POST', `${STORE}/events/${id}/holds`, body);

    expect((await hold({ seatIds })).status).toBe(422);
    expect((await hold({ seatIds: ['somewhere'] })).status).toBe(422);
    expect((await hold({ seatIds: [] })).status).toBe(422);
    expect(
      (await hold({ generalAdmission: [{ sectionId: details.sections[0]!.id, quantity: -1 }] }))
        .status,
    ).toBe(422);

    const seat = seatIds.slice(0, 1);
    const { id: holdId } = (await (await hold({ seatIds: seat })).json()) as Json<HoldView>;
    const { id: checkoutId } = (await (
      await visitor.send('POST', `${STORE}/holds/${holdId}/checkout`)
    ).json()) as Json<CheckoutView>;
    await visitor.send('POST', `/v1/pay/${checkoutId}`);
    expect((await hold({ seatIds: seat })).status).toBe(409);
  });

  it('lets a hold go after eight minutes, and then nobody can pay for it', async () => {
    const visitor = buyer();
    const { id } = await eventNamed(visitor, 'One Night, No Encore');
    const seatIds = await freeSeats(visitor, id, 1);
    const hold = (await (
      await visitor.send('POST', `${STORE}/events/${id}/holds`, { seatIds })
    ).json()) as Json<HoldView>;
    visitor.now = new Date(visitor.now.getTime() + 8 * 60_000);
    expect(await visitor.get(`${STORE}/holds/${hold.id}`)).toMatchObject({ status: 'expired' });
    expect((await visitor.send('POST', `${STORE}/holds/${hold.id}/checkout`)).status).toBe(409);
  });

  it('calls whoever joins the queue within twenty seconds, and nobody before', async () => {
    const visitor = buyer();
    const { id } = await eventNamed(visitor, 'One Night, No Encore');
    const room = `/v1/gate/rooms/${id}`;
    const place = (await (await visitor.send('POST', `${room}/places`, {})).json()) as {
      place: string;
      number: number;
    };
    const { called } = await visitor.get<{ called: number }>(room);
    expect(place.number).toBeGreaterThan(called);
    expect((await visitor.send('POST', `${room}/admissions`, place)).status).toBe(409);
    visitor.now = new Date(visitor.now.getTime() + 20_000);
    expect((await visitor.send('POST', `${room}/admissions`, place)).status).toBe(200);
  });

  it('shows a hall in which other people buy', async () => {
    const { id } = await eventNamed(buyer(), 'One Night, No Encore');
    const response = await buyer().send('GET', `${STORE}/events/${id}/live`);
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let text = '';
    while (!text.includes('event: snapshot')) {
      text += decoder.decode((await reader.read()).value);
    }
    await reader.cancel();
    expect(text).toContain('"seats":');
  });
});

describe('the organizer', () => {
  it('sees money that adds up, also after a refund', async () => {
    const visitor = organizer();
    const before = (await visitor.get<MoneyView>('/v1/money')).totals[0]!;
    const { orders } = await visitor.get<Json<OrderList>>('/v1/orders?status=sold&limit=100');
    const row = orders.find(({ provider }) => provider !== null)!;
    const order = await visitor.get<Json<OrderView>>(`/v1/orders/${row.id}`);
    const shows = async () =>
      (await visitor.get<Json<ShowList>>('/v1/events?when=upcoming')).shows.find(
        ({ id }) => id === order.event.id,
      );
    const showBefore = await shows();

    for (let time = 0; time < 2; time++) {
      const refund = await visitor.send('POST', `/v1/checkouts/${order.checkoutId}/refund`);
      expect(refund.status).toBe(204);
    }

    const after = (await visitor.get<MoneyView>('/v1/money')).totals[0]!;
    expect(after.refundedMinor).toBe(before.refundedMinor + order.totalMinor);
    expect(after.salesMinor - after.refundedMinor - after.feeMinor - after.gstMinor).toBe(
      after.yoursMinor,
    );
    expect(await visitor.get(`/v1/orders/${order.id}`)).toMatchObject({
      status: 'refunded',
      refunds: [{ amountMinor: order.totalMinor + order.bookingFeeMinor, status: 'succeeded' }],
    });
    expect((await shows())!.sold).toBe(showBefore!.sold - order.tickets);
  });

  it('is told that a change needs a real server', async () => {
    const response = await organizer().send('POST', '/v1/events', { name: 'New' });
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      code: 'demo.needs_server',
      message: expect.stringContaining('Nothing has changed') as string,
    });
  });

  it('shows nothing of it to a buyer, or to somebody who has not come in', async () => {
    for (const visitor of [buyer(), new Visitor()]) {
      for (const path of [
        '/v1/orders',
        '/v1/money',
        '/v1/events',
        '/v1/team',
        '/v1/reports/till',
      ]) {
        expect({ path, status: (await visitor.send('GET', path)).status }).toEqual({
          path,
          status: 401,
        });
      }
    }
  });
});

describe('whoever comes in', () => {
  it('is who they chose to be, until they leave', async () => {
    const visitor = organizer();
    expect(await visitor.get('/v1/auth/get-session')).toMatchObject({
      user: { name: 'Meera Rao' },
    });
    await visitor.send('POST', '/v1/auth/sign-out');
    expect(await visitor.get('/v1/auth/get-session')).toBeNull();
    expect((await visitor.send('GET', '/v1/account')).status).toBe(401);
  });

  it('keeps what they wished for and how they like the page', async () => {
    const visitor = buyer();
    const { id } = await eventNamed(visitor, 'One Night, No Encore');
    await visitor.send('PUT', `/v1/account/saved/${id}`);
    await visitor.send('PUT', `/v1/account/saved/${id}`);
    expect(await visitor.get('/v1/account/wishes')).toEqual({ saved: [id], waits: [] });
    await visitor.send('DELETE', `/v1/account/saved/${id}`);
    expect(await visitor.get('/v1/account/wishes')).toEqual({ saved: [], waits: [] });

    const preferences = { theme: 'light', hourCycle: 'h23', timezone: null };
    await visitor.send('PUT', '/v1/account/preferences', preferences);
    expect(await visitor.get('/v1/account')).toMatchObject({ preferences });
  });

  it('gets a clean no for what is not there', async () => {
    for (const path of ['/v1/nothing', `${STORE}/events/x`, '/v1/store/nobody', '/v1/orders/x']) {
      expect({ path, status: (await organizer().send('GET', path)).status }).toEqual({
        path,
        status: 404,
      });
    }
  });
});
