import {
  type DeliveryState,
  type Json,
  type NewWebhook,
  type WebhookDeliveries,
  type WebhookList,
} from '@kataar/shared';
import { toQueryString } from '@/common/helpers/query-string';
import { api, nullIfNotFound } from '@/common/services/api';
import type { Delivery, Webhook, WebhookValues } from '@/modules/settings/types/services';

const webhookApiPath = (id: string, rest = '') => `/v1/webhooks/${encodeURIComponent(id)}${rest}`;

export const webhooksQuery = {
  key: ['webhooks'],
  fetch: () => api.get<Json<WebhookList>>('/v1/webhooks').then(({ data }) => data),
};
/** Null when there is none. */
export const webhookQuery = (id: string) => ({
  key: ['webhooks', id],
  fetch: () => nullIfNotFound(api.get<Webhook>(webhookApiPath(id))),
});
export const createWebhook = (values: WebhookValues) =>
  api.post<Json<NewWebhook>>('/v1/webhooks', values);
export const updateWebhook = (id: string, change: Partial<WebhookValues> & { enabled?: boolean }) =>
  api.patch<Webhook>(webhookApiPath(id), change);
/** Gone already, after an answer that was lost or by somebody else, is what they wanted. */
export const removeWebhook = (id: string) => nullIfNotFound(api.delete(webhookApiPath(id)));
export const deliveriesQuery = (id: string, state: DeliveryState | null) => ({
  key: ['webhooks', id, 'deliveries', state],
  fetch: (cursor: string | null) =>
    api.get<Json<WebhookDeliveries>>(
      webhookApiPath(id, `/deliveries?${toQueryString({ state, cursor })}`),
    ),
});
export const sendTest = (id: string) => api.post<Delivery>(webhookApiPath(id, '/test'));
export const resendDelivery = (id: string, deliveryId: string) =>
  api.post<Delivery>(webhookApiPath(id, `/deliveries/${encodeURIComponent(deliveryId)}/resend`));
