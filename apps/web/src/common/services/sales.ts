import type { Json, MoneyView, OrderList, OrderView, ShowList, ShowListName, ShowSales } from '@kataar/shared';
import { api } from '@/common/services/api';

export type Shows = Json<ShowList>;
export type Show = Shows['shows'][number];
export type Sales = Json<ShowSales>;
export type SectionSales = Sales['sections'][number];
export type Orders = Json<OrderList>;
export type Order = Orders['orders'][number];
export type OrderDetails = Json<OrderView>;
export type Money = Json<MoneyView>;
export type Receipt = NonNullable<Sales['money']>;

/** Leaves out what is not set, so an empty filter is no filter. */
export const query = (values: Record<string, string | number | null | undefined>) =>
  new URLSearchParams(Object.entries(values).flatMap(([key, value]) => (value ? [[key, String(value)]] : []))).toString();

/** `group`: one row for all dates of a series. */
export const fetchShows = (when: ShowListName, page: { cursor?: string | null; limit?: number; group?: 'series' } = {}) => api<Shows>('GET', `/v1/events?${query({ when, ...page })}`);

/** Every show that can have orders: what is coming, then what is over. */
export async function fetchSoldShows() {
  const lists = await Promise.all([fetchShows('upcoming', { limit: 100 }), fetchShows('over', { limit: 100 })]);
  return lists.flatMap(({ shows }) => shows);
}

export const fetchSales = (eventId: string) => api<Sales>('GET', `/v1/events/${encodeURIComponent(eventId)}/sales`);

interface OrderQuery {
  eventId?: string | null;
  status?: string | null;
  refundRefused?: 'true' | null;
  q?: string | null;
  cursor?: string | null;
  limit?: number;
}
export const fetchOrders = (filters: OrderQuery = {}) => api<Orders>('GET', `/v1/orders?${query({ ...filters })}`);

export const fetchOrder = (orderId: string) => api<OrderDetails>('GET', `/v1/orders/${encodeURIComponent(orderId)}`);

/** Of tickets whose money never came through Kataar. Asked twice, it is cancelled once. */
export const cancelOrder = (orderId: string) => api('POST', `/v1/orders/${encodeURIComponent(orderId)}/cancel`);

export const fetchMoney = () => api<Money>('GET', '/v1/money');
