import {
  indiaDay,
  type Json,
  type MoneyView,
  ORDER_STATUS,
  type OrderList,
  type PayoutsView,
  type Receipt,
  REFUND_REASON,
  REFUND_STATUS,
  type SalesReport,
  type ShowSales,
} from '@kataar/shared';
import { MADE_UP } from '../constants/demo.ts';
import { idFor } from '../helpers/made-up-ids.ts';
import { found, needsServer } from '../helpers/refusal.ts';
import type { Order, Show } from '../types/organizer.ts';
import type { Answer, Question } from '../types/question.ts';
import { recorded } from './recorded.ts';

export const ordersOf = (question: Question): Json<OrderList>['orders'] =>
  recorded<Json<OrderList>>(question, '/v1/orders').orders;

/** Those that this visitor gave the money back for. */
export const refundedOrders = (question: Question): Order[] => {
  const orders = ordersOf(question);
  return question.visit.refunded.flatMap((place) => {
    const order = orders[place];
    return order ? [recorded<Order>(question, `/v1/orders/${order.id}`)] : [];
  });
};

/** What our fee was goes back too, so all four change together. */
export const lessRefunds = <T extends Receipt>(receipt: T, orders: Order[]): T =>
  orders.reduce(
    (left, { totalMinor, payment }) => ({
      ...left,
      refundedMinor: left.refundedMinor + totalMinor,
      feeMinor: left.feeMinor - (payment?.feeMinor ?? 0),
      gstMinor: left.gstMinor - (payment?.gstMinor ?? 0),
      yoursMinor: left.yoursMinor - (payment?.yoursMinor ?? 0),
    }),
    receipt,
  );

const ofEvent = (orders: Order[], eventId: string) =>
  orders.filter(({ event }) => event.id === eventId);
const ticketsIn = (orders: Order[]) => orders.reduce((sum, { tickets }) => sum + tickets, 0);

export const showAfterRefunds = (show: Show, refunded: Order[]): Show => {
  const orders = ofEvent(refunded, show.id);
  const tickets = ticketsIn(orders);
  const givenBackMinor = orders.reduce((sum, { totalMinor }) => sum + totalMinor, 0);
  return {
    ...show,
    sold: show.sold - tickets,
    available: show.available + tickets,
    sales: show.sales && { ...show.sales, grossMinor: show.sales.grossMinor - givenBackMinor },
  };
};

export const salesAfterRefunds = (sales: Json<ShowSales>, refunded: Order[]): Json<ShowSales> => {
  const orders = ofEvent(refunded, sales.show.id);
  const lines = orders.flatMap((order) => order.lines);
  return {
    ...sales,
    show: showAfterRefunds(sales.show, refunded),
    money: sales.money && lessRefunds(sales.money, orders),
    sections: sales.sections.map((section) => {
      const free = lines.filter((line) => line.section === section.name).length;
      return { ...section, sold: section.sold - free, available: section.available + free };
    }),
  };
};

export const moneyAfterRefunds = (money: MoneyView, refunded: Order[]): MoneyView => ({
  totals: money.totals.map((total) => lessRefunds(total, refunded)),
  shows: money.shows.map((show) => lessRefunds(show, ofEvent(refunded, show.event.id))),
});

export const payoutsAfterRefunds = (
  payouts: Json<PayoutsView>,
  refunded: Order[],
): Json<PayoutsView> => ({
  ...payouts,
  upcoming: payouts.upcoming.map((payout) => {
    const orders = ofEvent(refunded, payout.event.id);
    const takenMinor = orders.reduce((sum, { payment }) => sum + (payment?.yoursMinor ?? 0), 0);
    return { ...payout, amountMinor: payout.amountMinor - takenMinor };
  }),
});

export const reportAfterRefunds = (
  report: SalesReport,
  refunded: Order[],
  now: Date,
): SalesReport => {
  const givenBackMinor = refunded.reduce((sum, { totalMinor }) => sum + totalMinor, 0);
  return {
    ...report,
    refundedTickets: report.refundedTickets + ticketsIn(refunded),
    totals: report.totals.map((total) => lessRefunds(total, refunded)),
    days: report.days.map((day) =>
      day.day === indiaDay(now)
        ? { ...day, refundedMinor: day.refundedMinor + givenBackMinor }
        : day,
    ),
    shows: report.shows.map((show) => lessRefunds(show, ofEvent(refunded, show.event.id))),
  };
};

export const orderAfterRefund = (order: Order, place: number, now: Date): Order => ({
  ...order,
  status: ORDER_STATUS.REFUNDED,
  lines: order.lines.map((line) => ({ ...line, cancelled: true })),
  refunds: [
    {
      id: idFor(MADE_UP.REFUND, place, 1),
      reason: REFUND_REASON.ORGANIZER_REQUEST,
      status: REFUND_STATUS.SUCCEEDED,
      amountMinor: order.totalMinor + order.bookingFeeMinor,
      currency: order.currency,
      providerRefundId: `rfnd_demo${place}`,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
  ],
});

/** Safe to send twice. */
export const refundOrder: Answer = (question) => {
  const { visit, params } = question;
  const orders = ordersOf(question);
  const place = orders.findIndex(
    ({ id }) => recorded<Order>(question, `/v1/orders/${id}`).checkoutId === params.id,
  );
  const { status } = found(orders[place]);
  if (status !== ORDER_STATUS.SOLD) {
    throw needsServer();
  }
  if (!visit.refunded.includes(place)) {
    question.visit = { ...visit, refunded: [...visit.refunded, place] };
  }
};
