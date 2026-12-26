import {
  indiaDay,
  type Json,
  type MoneyView,
  type PayoutsView,
  type SalesReport,
  type ShowList,
  type ShowSales,
  type TillView,
} from '@kataar/shared';
import { found } from '../helpers/refusal.ts';
import type { Answer } from '../types/question.ts';
import { assertOrganizer, recorded } from './recorded.ts';
import {
  moneyAfterRefunds,
  payoutsAfterRefunds,
  refundedOrders,
  reportAfterRefunds,
  salesAfterRefunds,
  showAfterRefunds,
} from './refunds.ts';

/** For everything that nothing in the demo changes. */
export const asRecorded =
  (pathOf: (params: Readonly<Record<string, string>>) => string): Answer =>
  (question) =>
    recorded(question, pathOf(question.params));

export const listShows: Answer = (question): Json<ShowList> => {
  const { query } = question;
  const asked = new URLSearchParams();
  for (const name of ['group', 'when']) {
    const value = query.get(name);
    if (value) {
      asked.set(name, value);
    }
  }
  const list = recorded<Json<ShowList>>(question, `/v1/events?${asked}`);
  const refunded = refundedOrders(question);
  return {
    now: question.now.toISOString(),
    shows: list.shows.map((show) => showAfterRefunds(show, refunded)),
    nextCursor: null,
  };
};

export const showSales: Answer = (question): Json<ShowSales> => {
  const sales = recorded<Json<ShowSales>>(
    question,
    `/v1/events/${found(question.params.id)}/sales`,
  );
  return {
    ...salesAfterRefunds(sales, refundedOrders(question)),
    now: question.now.toISOString(),
  };
};

export const money: Answer = (question): MoneyView =>
  moneyAfterRefunds(recorded(question, '/v1/money'), refundedOrders(question));

export const payouts: Answer = (question): Json<PayoutsView> => ({
  ...payoutsAfterRefunds(recorded(question, '/v1/payouts'), refundedOrders(question)),
  now: question.now.toISOString(),
});

/** Nobody has sold at the door in the recording. */
export const till: Answer = (question): TillView => {
  assertOrganizer(question);
  return { day: question.query.get('day') ?? indiaDay(question.now), ways: [] };
};

/**
 * All the money of the recording came in on its last day, which is always today. So a period with today in it has all of it, and any
 * other has only the free tickets of its days.
 */
export const report: Answer = (question): SalesReport => {
  const { query, now } = question;
  const whole = reportAfterRefunds(
    recorded(question, '/v1/reports/sales'),
    refundedOrders(question),
    now,
  );
  const from = query.get('from') ?? '';
  const to = query.get('to') ?? indiaDay(now);
  const days = whole.days.filter(({ day }) => day >= from && day <= to);
  const tickets = days.reduce((sum, day) => sum + day.tickets, 0);
  const hasToday = from <= indiaDay(now) && to >= indiaDay(now);
  return hasToday
    ? { ...whole, days, tickets }
    : { everSold: true, tickets, refundedTickets: 0, totals: [], days, shows: [] };
};
