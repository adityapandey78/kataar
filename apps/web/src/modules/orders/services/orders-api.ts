import { api } from '@/common/services/api';
import { fetchShows } from '@/common/services/sales';

/** Every show that can have orders: what is coming, then what is over. */
export async function fetchSoldShows() {
  const lists = await Promise.all([fetchShows('upcoming', { limit: 100 }), fetchShows('over', { limit: 100 })]);
  return lists.flatMap(({ shows }) => shows);
}

export const refundOrder = (checkoutId: string) => api('POST', `/v1/checkouts/${encodeURIComponent(checkoutId)}/refund`);
