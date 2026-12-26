import {
  type Json,
  ORDER_STATUS,
  type OrderList,
  type OrderView,
  QUERY_FLAG,
} from '@kataar/shared';
import { found } from '../helpers/refusal.ts';
import type { Answer } from '../types/question.ts';
import { recorded } from './recorded.ts';
import { orderAfterRefund, ordersOf } from './refunds.ts';

const ORDERS_ON_PAGE = 50;

export const listOrders: Answer = (question): Json<OrderList> => {
  const { query, visit } = question;
  const [eventId, status, from, to] = ['eventId', 'status', 'from', 'to'].map((name) =>
    query.get(name),
  );
  const text = query.get('q')?.trim().toLowerCase();
  const matching = ordersOf(question)
    .map((order, place) =>
      visit.refunded.includes(place) ? { ...order, status: ORDER_STATUS.REFUNDED } : order,
    )
    .filter(
      (order) =>
        (!eventId || order.event.id === eventId) &&
        (!status || order.status === status) &&
        (!from || order.createdAt >= from) &&
        (!to || order.createdAt < to) &&
        (query.get('refundRefused') !== QUERY_FLAG.TRUE || order.refundRefused) &&
        (!text ||
          order.reference.toLowerCase() === text ||
          Boolean(order.buyer?.email?.toLowerCase().includes(text))),
    );
  const start = Number(query.get('cursor')) || 0;
  const end = start + (Number(query.get('limit')) || ORDERS_ON_PAGE);
  return {
    orders: matching.slice(start, end),
    nextCursor: matching.length > end ? String(end) : null,
  };
};

export const getOrder: Answer = (question): Json<OrderView> => {
  const { params, visit, now } = question;
  const place = ordersOf(question).findIndex(({ id }) => id === params.id);
  const order = recorded<Json<OrderView>>(question, `/v1/orders/${found(params.id)}`);
  return visit.refunded.includes(place) ? orderAfterRefund(order, place, now) : order;
};
