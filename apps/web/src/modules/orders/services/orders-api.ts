import { HTTP_METHOD } from '@kataar/shared';
import { api } from '@/common/services/api';
import { fetchOrders } from '@/common/services/sales';
import { type Filters, toQuery } from '@/modules/orders/helpers/order-filters';

/** The answer remembers its question, so an old empty list is never blamed on new words. */
export const orderListQuestion = (asked: Filters, timeZone: string) => ({
  key: ['orders', 'pages', asked, timeZone],
  ask: (cursor: string | null) =>
    fetchOrders({ ...toQuery(asked, timeZone), cursor }).then((page) => ({ ...page, asked })),
});

/** Sends a refund the provider refused once more. */
export const retryRefund = (refundId: string) =>
  api(HTTP_METHOD.POST, `/v1/refunds/${encodeURIComponent(refundId)}/retry`);

export const refundOrder = (checkoutId: string) =>
  api(HTTP_METHOD.POST, `/v1/checkouts/${encodeURIComponent(checkoutId)}/refund`);
