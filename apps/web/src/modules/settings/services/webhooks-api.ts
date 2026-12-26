import {
  type DeliveryState,
  HTTP_METHOD,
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
  fetch: () => api<Json<WebhookList>>(HTTP_METHOD.GET, '/v1/webhooks').then(({ data }) => data),
};
/** Null when there is none. */
export const webhookQuery = (id: string) => ({
  key: ['webhooks', id],
  fetch: () => nullIfNotFound(api<Webhook>(HTTP_METHOD.GET, webhookApiPath(id))),
});
export const createWebhook = (values: WebhookValues) =>
  api<Json<NewWebhook>>(HTTP_METHOD.POST, '/v1/webhooks', values);
export const updateWebhook = (id: string, change: Partial<WebhookValues> & { enabled?: boolean }) =>
  api<Webhook>(HTTP_METHOD.PATCH, webhookApiPath(id), change);
/** Gone already, after an answer that was lost or by somebody else, is what they wanted. */
export const removeWebhook = (id: string) =>
  nullIfNotFound(api(HTTP_METHOD.DELETE, webhookApiPath(id)));
export const deliveriesQuery = (id: string, state: DeliveryState | null) => ({
  key: ['webhooks', id, 'deliveries', state],
  fetch: (cursor: string | null) =>
    api<Json<WebhookDeliveries>>(
      HTTP_METHOD.GET,
      webhookApiPath(id, `/deliveries?${toQueryString({ state, cursor })}`),
    ),
});
export const sendTest = (id: string) =>
  api<Delivery>(HTTP_METHOD.POST, webhookApiPath(id, '/test'));
export const resendDelivery = (id: string, deliveryId: string) =>
  api<Delivery>(
    HTTP_METHOD.POST,
    webhookApiPath(id, `/deliveries/${encodeURIComponent(deliveryId)}/resend`),
  );
