import { describe, expect, it } from 'vitest';
import {
  indiaDay,
  type Json,
  type MoneyView,
  type OrderList,
  type OrderView,
  type PayoutsView,
  type SalesReport,
  type ShowList,
  type ShowSales,
} from '@kataar/shared';
import { buyer, organizer, Visitor } from './visitor.ts';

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

  it('gives back the money of one order, and of no other event', async () => {
    const visitor = organizer();
    const { orders } = await visitor.get<Json<OrderList>>('/v1/orders?status=sold&limit=100');
    const paid = orders.filter(({ provider }) => provider !== null);
    const order = await visitor.get<Json<OrderView>>(`/v1/orders/${paid[0]!.id}`);
    const eventId = order.event.id;
    const today = indiaDay(visitor.now);
    const look = async () => ({
      shows: (await visitor.get<Json<ShowList>>('/v1/events?when=upcoming')).shows,
      money: (await visitor.get<MoneyView>('/v1/money')).shows,
      payouts: (await visitor.get<Json<PayoutsView>>('/v1/payouts')).upcoming,
      report: await visitor.get<SalesReport>(`/v1/reports/sales?from=${today}&to=${today}`),
      sales: await visitor.get<Json<ShowSales>>(`/v1/events/${eventId}/sales`),
    });
    const before = await look();
    await visitor.send('POST', `/v1/checkouts/${order.checkoutId}/refund`);
    const after = await look();

    const others = (seen: typeof before) => ({
      shows: seen.shows.filter(({ id }) => id !== eventId),
      money: seen.money.filter(({ event }) => event.id !== eventId),
      payouts: seen.payouts.filter(({ event }) => event.id !== eventId),
      report: seen.report.shows.filter(({ event }) => event.id !== eventId),
    });
    expect(others(after)).toEqual(others(before));
    expect(others(after).shows.length).toBeGreaterThan(1);

    const { yoursMinor } = order.payment!;
    const payoutOf = (seen: typeof before) =>
      seen.payouts.find(({ event }) => event.id === eventId)!.amountMinor;
    expect(payoutOf(after)).toBe(payoutOf(before) - yoursMinor);
    expect(after.report.totals[0]!.yoursMinor).toBe(
      before.report.totals[0]!.yoursMinor - yoursMinor,
    );
    expect(after.report.refundedTickets).toBe(before.report.refundedTickets + order.tickets);
    const soldIn = (seen: typeof before) =>
      seen.sales.sections.reduce((sum, { sold }) => sum + sold, 0);
    expect(soldIn(after)).toBe(soldIn(before) - order.tickets);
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
