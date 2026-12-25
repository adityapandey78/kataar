import {
  GROUP_EVENTS_BY,
  HTTP_METHOD,
  type Json,
  type MoneyView,
  type OrderList,
  type OrderView,
  type ShowList,
  type ShowListName,
  type ShowNames,
  type ShowSales,
} from '@kataar/shared';
import { api, orNull } from '@/common/services/api';

export type Shows = Json<ShowList>;
export type Show = Shows['shows'][number];
export type ShowName = Json<ShowNames>['shows'][number];
export type Sales = Json<ShowSales>;
export type SectionSales = Sales['sections'][number];
export type Orders = Json<OrderList>;
export type Order = Orders['orders'][number];
export type OrderDetails = Json<OrderView>;
export type Money = Json<MoneyView>;
export type Receipt = NonNullable<Sales['money']>;

/** Leaves out what is not set, so an empty filter is no filter. */
export const query = (values: Record<string, string | number | null | undefined>) =>
  new URLSearchParams(
    Object.entries(values).flatMap(([key, value]) => (value ? [[key, String(value)]] : [])),
  ).toString();

interface ShowQuery {
  limit?: number;
  /** One row for all dates of a series. */
  group?: typeof GROUP_EVENTS_BY.SERIES;
}
const fetchShows = (when: ShowListName, page: ShowQuery & { cursor?: string | null } = {}) =>
  api<Shows>(HTTP_METHOD.GET, `/v1/events?${query({ when, ...page })}`);
export const showsQuestion = (when: ShowListName, page: ShowQuery = {}) => ({
  key: ['shows', when, page],
  ask: () => fetchShows(when, page),
});
export const allShowsQuestion = (when: ShowListName, page: Pick<ShowQuery, 'group'> = {}) => ({
  key: ['shows', when, 'pages', page],
  ask: (cursor: string | null) => fetchShows(when, { ...page, cursor }),
});

/** Every show that can have orders: what is coming, then what is over. */
export const showNamesQuestion = {
  key: ['shows', 'names'],
  ask: () => api<Json<ShowNames>>(HTTP_METHOD.GET, '/v1/events/names').then(({ shows }) => shows),
};

export const salesQuestion = (eventId: string) => ({
  key: ['sales', eventId],
  ask: () => orNull(api<Sales>(HTTP_METHOD.GET, `/v1/events/${encodeURIComponent(eventId)}/sales`)),
});

interface OrderQuery {
  /** Moments, and not days. */
  from?: string;
  to?: string;
  eventId?: string | null;
  status?: string | null;
  refundRefused?: 'true' | null;
  q?: string | null;
  cursor?: string | null;
  limit?: number;
}
export const fetchOrders = (filters: OrderQuery) =>
  api<Orders>(HTTP_METHOD.GET, `/v1/orders?${query({ ...filters })}`);
/** The newest of them. */
export const ordersQuestion = (filters: OrderQuery) => ({
  key: ['orders', filters],
  ask: () => fetchOrders(filters),
});

export const fetchOrder = (orderId: string) =>
  api<OrderDetails>(HTTP_METHOD.GET, `/v1/orders/${encodeURIComponent(orderId)}`);
export const orderQuestion = (orderId: string) => ({
  key: ['order', orderId],
  ask: () => orNull(fetchOrder(orderId)),
});

/** Of tickets whose money never came through Kataar. Asked twice, it is cancelled once. */
export const cancelOrder = (orderId: string) =>
  api(HTTP_METHOD.POST, `/v1/orders/${encodeURIComponent(orderId)}/cancel`);

export const moneyQuestion = {
  key: ['money'],
  ask: () => api<Money>(HTTP_METHOD.GET, '/v1/money'),
};
