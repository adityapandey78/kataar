import { type Json, type ShowListName, type ShowNames } from '@kataar/shared';
import { toQueryString } from '@/common/helpers/query-string';
import { api, nullIfNotFound } from '@/common/services/api';
import type {
  Money,
  OrderDetails,
  OrderQuery,
  Orders,
  Sales,
  ShowQuery,
  Shows,
} from '@/common/types/services';

const fetchShows = (when: ShowListName, page: ShowQuery & { cursor?: string | null } = {}) =>
  api.get<Shows>(`/v1/events?${toQueryString({ when, ...page })}`);
export const showsQuery = (when: ShowListName, page: ShowQuery = {}) => ({
  key: ['shows', when, page],
  fetch: () => fetchShows(when, page),
});
export const allShowsQuery = (when: ShowListName, page: Pick<ShowQuery, 'group'> = {}) => ({
  key: ['shows', when, 'pages', page],
  fetch: (cursor: string | null) => fetchShows(when, { ...page, cursor }),
});

export const showNamesQuery = {
  key: ['shows', 'names'],
  fetch: () => api.get<Json<ShowNames>>('/v1/events/names').then(({ shows }) => shows),
};

export const salesQuery = (eventId: string) => ({
  key: ['sales', eventId],
  fetch: () => nullIfNotFound(api.get<Sales>(`/v1/events/${encodeURIComponent(eventId)}/sales`)),
});

export const fetchOrders = (filters: OrderQuery) =>
  api.get<Orders>(`/v1/orders?${toQueryString({ ...filters })}`);
export const ordersQuery = (filters: OrderQuery) => ({
  key: ['orders', filters],
  fetch: () => fetchOrders(filters),
});

export const fetchOrder = (orderId: string) =>
  api.get<OrderDetails>(`/v1/orders/${encodeURIComponent(orderId)}`);
export const orderQuery = (orderId: string) => ({
  key: ['order', orderId],
  fetch: () => nullIfNotFound(fetchOrder(orderId)),
});

/** Of tickets whose money never came through Kataar. Asked twice, it is cancelled once. */
export const cancelOrder = (orderId: string) =>
  api.post(`/v1/orders/${encodeURIComponent(orderId)}/cancel`);

export const moneyQuery = {
  key: ['money'],
  fetch: () => api.get<Money>('/v1/money'),
};
