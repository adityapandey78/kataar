import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type CheckoutView,
  type EventDetails,
  isFreeAt,
  type Json,
  type LiveMessages,
  MINUTE_MS,
  type MyTickets,
  type SeatMap,
  type TicketCodes,
} from '@kataar/shared';
import {
  buyer,
  eventNamed,
  freeSeats,
  hold,
  startCheckout,
  STORE,
  type Visitor,
} from './visitor.ts';

const messageOf = <Name extends keyof LiveMessages>(
  bytes: Uint8Array | undefined,
): LiveMessages[Name] =>
  JSON.parse(/^data: (.*)$/m.exec(new TextDecoder().decode(bytes))![1]!) as LiveMessages[Name];

const snapshotOf = async (visitor: Visitor, eventId: string) => {
  const live = await visitor.send('GET', `${STORE}/events/${eventId}/live`);
  const reader = live.body!.getReader();
  await reader.read();
  const { seats } = messageOf<'snapshot'>((await reader.read()).value);
  await reader.cancel();
  return { seats: new Uint8Array(Buffer.from(seats, 'base64')) };
};

/** A buyer who holds one seat of a hall. */
const withSeat = async () => {
  const visitor = buyer();
  const { id: eventId } = await eventNamed(visitor, 'One Night, No Encore');
  const seatIds = await freeSeats(visitor, eventId, 1);
  return { visitor, eventId, held: await hold(visitor, eventId, seatIds) };
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('buying', () => {
  it('goes from the seat to the ticket and its code', async () => {
    const visitor = buyer();
    const { id } = await eventNamed(visitor, 'One Night, No Encore');
    const seatIds = await freeSeats(visitor, id, 2);
    const held = await hold(visitor, id, seatIds);
    expect(held).toMatchObject({ status: 'active', eventId: id, seatIds });
    expect(held.seats).toHaveLength(2);

    const checkout = await startCheckout(visitor, held.id);
    expect(checkout).toMatchObject({ status: 'awaiting_payment', holdId: held.id });

    await visitor.send('POST', `/v1/pay/${checkout.clientParams!.orderId}`);
    const paid = await visitor.get<Json<CheckoutView>>(`${STORE}/checkouts/${checkout.id}`);
    expect(paid.status).toBe('completed');

    const { tickets } = await visitor.get<Json<MyTickets>>('/v1/account/tickets');
    const mine = tickets.filter(({ bookingId }) => bookingId === paid.bookingId);
    expect(mine.map(({ seat }) => seat)).toEqual(
      held.seats.map(({ row, number }) => ({ row, number })),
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
    const ask = (body: object) => visitor.send('POST', `${STORE}/events/${id}/holds`, body);

    expect((await ask({ seatIds })).status).toBe(422);
    expect((await ask({ seatIds: ['somewhere'] })).status).toBe(422);
    expect((await ask({ seatIds: [] })).status).toBe(422);
    expect(
      (await ask({ generalAdmission: [{ sectionId: details.sections[0]!.id, quantity: -1 }] }))
        .status,
    ).toBe(422);

    const seat = seatIds.slice(0, 1);
    const { id: holdId } = await hold(visitor, id, seat);
    const { id: checkoutId } = await startCheckout(visitor, holdId);
    await visitor.send('POST', `/v1/pay/${checkoutId}`);
    expect((await ask({ seatIds: seat })).status).toBe(409);
  });

  it('lets a hold go after eight minutes, and then nobody can pay for it', async () => {
    const { visitor, held } = await withSeat();
    const checkout = await startCheckout(visitor, held.id);
    const start = visitor.now.getTime();

    visitor.now = new Date(start + 8 * MINUTE_MS - 1_000);
    expect(await visitor.get(`${STORE}/holds/${held.id}`)).toMatchObject({ status: 'active' });

    visitor.now = new Date(start + 8 * MINUTE_MS);
    expect(await visitor.get(`${STORE}/holds/${held.id}`)).toMatchObject({ status: 'expired' });
    expect((await visitor.send('POST', `/v1/pay/${checkout.id}`)).status).toBe(409);
    expect((await visitor.send('POST', `${STORE}/holds/${held.id}/checkout`)).status).toBe(409);
    expect(await visitor.get(`${STORE}/checkouts/${checkout.id}`)).toMatchObject({
      status: 'expired',
      bookingId: null,
    });
  });

  it('gives nothing away that costs money', async () => {
    const { visitor, held } = await withSeat();
    expect((await visitor.send('POST', `${STORE}/holds/${held.id}/claim`)).status).toBe(409);
    expect(await visitor.get(`${STORE}/holds/${held.id}`)).toMatchObject({ status: 'active' });
  });

  it('takes the price from the page of the event, with the booking fee in it once', async () => {
    const { visitor, eventId, held } = await withSeat();
    const details = await visitor.get<Json<EventDetails>>(`${STORE}/events/${eventId}`);
    const section = details.sections.find(({ name }) => name === held.seats[0]!.section)!;
    const checkout = await startCheckout(visitor, held.id);
    expect(checkout.amountMinor).toBe(section.priceMinor);
    expect(held.bookingFeeMinor).toBe(section.bookingFeeMinor);
    expect(section.bookingFeeMinor).toBeGreaterThan(0);
  });

  it('lets go of a seat that somebody does not want any more, but not of a ticket', async () => {
    const { visitor, eventId, held } = await withSeat();
    expect((await visitor.send('DELETE', `${STORE}/holds/${held.id}`)).status).toBe(204);
    expect((await visitor.send('GET', `${STORE}/holds/${held.id}`)).status).toBe(404);

    const again = await hold(visitor, eventId, held.seatIds);
    expect(again.status).toBe('active');
    const checkout = await startCheckout(visitor, again.id);
    await visitor.send('POST', `/v1/pay/${checkout.id}`);
    expect((await visitor.send('DELETE', `${STORE}/holds/${again.id}`)).status).toBe(409);
  });

  it('refuses a seat that was sold when all of this was recorded', async () => {
    const visitor = buyer();
    const { id } = await eventNamed(visitor, 'Midnight Qawwali');
    const { seats } = await snapshotOf(visitor, id);
    const { sections } = await visitor.get<Json<SeatMap>>(`${STORE}/events/${id}/seatmap`);
    const { firstIndex, seatIds } = await visitor.get<{ firstIndex: number; seatIds: string[] }>(
      `${STORE}/events/${id}/sections/${sections[0]!.id}/seats`,
    );
    const statusOf = async (isFree: boolean) => {
      const place = seatIds.findIndex((_, n) => isFreeAt(seats, firstIndex + n) === isFree);
      const response = await visitor.send('POST', `${STORE}/events/${id}/holds`, {
        seatIds: [seatIds[place]],
      });
      return response.status;
    };
    expect(await statusOf(false)).toBe(409);
    expect(await statusOf(true)).toBe(200);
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

  it('shows somebody their own seat as taken, and other people who buy', async () => {
    const { visitor, eventId, held } = await withSeat();
    const before = await snapshotOf(buyer(), eventId);
    const after = await snapshotOf(visitor, eventId);
    const taken = Array.from({ length: before.seats.length * 8 }, (_, n) => n).filter(
      (n) => isFreeAt(before.seats, n) && !isFreeAt(after.seats, n),
    );
    expect(taken).toHaveLength(held.seatIds.length);

    // Somebody picks the first of two free seats beside each other
    const pair = after.seats.length * 8 - 1;
    const first = Array.from({ length: pair }, (_, n) => n).find(
      (n) => isFreeAt(after.seats, n) && isFreeAt(after.seats, n + 1),
    )!;
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(first / (after.seats.length * 8));
    const live = await visitor.send('GET', `${STORE}/events/${eventId}/live`);
    const reader = live.body!.getReader();
    await reader.read();
    await reader.read();
    await vi.advanceTimersByTimeAsync(4_000);
    const { taken: bought } = messageOf<'delta'>((await reader.read()).value);
    await reader.cancel();
    expect(bought).toEqual([first, first + 1]);
  });
});
