import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ticketKeyPair, verifyTicketCode } from '../src/modules/tickets/domain/ticket-code.js';
import { type Checkout, CheckoutDriver, eventually, fakeProviderEnv } from './checkout-driver.js';
import { FakePaymentProviders } from './fakes/payment-providers.js';
import type { PublishedEvent } from './fixtures.js';
import { Client, createOrganizer, createTestApp, type Organizer, ownerQuery, signInBuyer, type TestApp, testEnv } from './support.js';

interface Ticket {
  id: string;
  status: string;
  ticketType: string;
  section: string;
  seat: { row: string; number: number } | null;
  event: { id: string; name: string };
}

describe('tickets (e2e)', () => {
  let fake: FakePaymentProviders;
  let t: TestApp;
  let organizer: Organizer;
  let driver: CheckoutDriver;
  let store: string;

  beforeAll(async () => {
    fake = await FakePaymentProviders.start();
    t = await createTestApp([], fakeProviderEnv(fake));
    organizer = await createOrganizer(t, 'tickets');
    driver = new CheckoutDriver(t, organizer, fake);
    store = `/v1/store/${organizer.slug}`;
  });

  afterAll(async () => {
    await t.app.close();
    await fake.close();
  });

  const walletOf = async (buyer: Client) => (await buyer.request('GET', `${store}/tickets`)).json<{ tickets: Ticket[] }>().tickets;

  /** Two seats (A1, A2) and three standing places, bought and paid for. */
  const buy = async (buyer: Client, onSale: PublishedEvent) => {
    const [stalls, floor] = onSale.venue.sections;
    const { seats } = (await organizer.api('GET', `/v1/events/${onSale.event.id}/seats?sectionId=${stalls?.id}`)).json<{
      seats: { seatId: string; available: boolean }[];
    }>();
    const hold = await buyer.request('POST', `${store}/events/${onSale.event.id}/holds`, {
      body: {
        seatIds: seats.filter((seat) => seat.available).slice(0, 2).map((seat) => seat.seatId),
        generalAdmission: [{ sectionId: floor?.id, quantity: 3 }],
      },
    });
    const opened = await buyer.request('POST', `${store}/holds/${hold.json<{ id: string }>().id}/checkout`, { body: { provider: 'razorpay' } });
    const checkout = opened.json<Checkout>();
    const webhook = driver.buyerPays(checkout);
    await driver.deliver(webhook);
    return { checkout, webhook };
  };

  it('gives the buyer one ticket per seat and per standing place once they have paid', async () => {
    const buyer = await signInBuyer(t);
    const onSale = await driver.theatre();
    await buy(buyer, onSale);

    const tickets = await walletOf(buyer);
    expect(tickets).toHaveLength(5);
    expect(tickets.every((ticket) => ticket.status === 'valid' && ticket.event.id === onSale.event.id)).toBe(true);
    expect(tickets.filter((ticket) => ticket.seat).map((ticket) => [ticket.section, ticket.ticketType, ticket.seat])).toEqual([
      ['Stalls', 'Stalls', { row: 'A', number: 1 }],
      ['Stalls', 'Stalls', { row: 'A', number: 2 }],
    ]);
    expect(tickets.filter((ticket) => !ticket.seat).map((ticket) => ticket.section)).toEqual(['Floor', 'Floor', 'Floor']);
  });

  it('issues once however often the payment is reported', async () => {
    const buyer = await signInBuyer(t);
    const { webhook } = await buy(buyer, await driver.theatre());
    await Promise.all([driver.deliver(webhook), driver.deliver(webhook)]);

    expect(await walletOf(buyer)).toHaveLength(5);
  });

  it('issues box office tickets with no owner', async () => {
    const hold = await driver.heldSeats(await driver.theatre());
    const booking = (await organizer.api('POST', `/v1/holds/${hold.id}/confirm`)).json<{ id: string }>();

    expect(await ownerQuery('select owner_id from tickets where booking_id = $1', [booking.id])).toEqual([{ owner_id: null }, { owner_id: null }]);
  });

  it('shows codes a scanner accepts, for the ticket\'s owner only', async () => {
    const [asha, ravi] = [await signInBuyer(t), await signInBuyer(t)];
    const onSale = await driver.theatre();
    await buy(asha, onSale);
    const [ticket] = await walletOf(asha);
    const url = `${store}/tickets/${ticket?.id}/codes`;

    const res = await asha.request('GET', url);
    expect(res.headers['cache-control']).toBe('no-store');
    const [first] = res.json<{ codes: { code: string }[] }>().codes;
    const { publicKey } = ticketKeyPair(testEnv().TICKET_SIGNING_KEY);
    expect(verifyTicketCode(publicKey, first?.code ?? '', onSale.event.id, t.clock.now())).toBe(ticket?.id);

    expect(await walletOf(ravi)).toEqual([]);
    expect((await ravi.request('GET', url)).statusCode).toBe(404);
    expect((await new Client(t.http).request('GET', url)).statusCode).toBe(401);
    expect((await asha.request('GET', `${store}/tickets/${randomUUID()}/codes`)).statusCode).toBe(404);
  });

  it('cancels every ticket of a refunded booking and stops its codes; the seats can be sold again', async () => {
    const buyer = await signInBuyer(t);
    const onSale = await driver.theatre();
    const { checkout } = await buy(buyer, onSale);
    await driver.refund(checkout.id);
    await eventually(() => driver.getCheckout(checkout.id), (current) => current.status === 'refunded');

    const tickets = await walletOf(buyer);
    expect(tickets.map((ticket) => ticket.status)).toEqual(Array(5).fill('cancelled'));
    expect((await buyer.request('GET', `${store}/tickets/${tickets[0]?.id}/codes`)).json()).toMatchObject({ code: 'ticket.cancelled' });

    const next = await signInBuyer(t);
    await buy(next, onSale);
    expect((await walletOf(next)).map((ticket) => ticket.status)).toEqual(Array(5).fill('valid'));
  });
});
