import { api } from '@/common/services/api';

/** Sends a refund the provider refused once more. */
export const retryRefund = (refundId: string) => api('POST', `/v1/refunds/${encodeURIComponent(refundId)}/retry`);

export const refundOrder = (checkoutId: string) => api('POST', `/v1/checkouts/${encodeURIComponent(checkoutId)}/refund`);
