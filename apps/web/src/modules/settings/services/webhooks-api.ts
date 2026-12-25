import type {
  DeliveryState,
  Json,
  NewWebhook,
  WebhookDeliveries,
  WebhookDelivery,
  WebhookEvent,
  WebhookList,
  WebhookView,
} from '@kataar/shared';
import { api, orNull } from '@/common/services/api';
import { query } from '@/common/services/sales';

export type Webhook = Json<WebhookView>;
export type Delivery = Json<WebhookDelivery>;
export interface WebhookValues {
  url: string;
  events: WebhookEvent[];
}

const at = (id: string, rest = '') => `/v1/webhooks/${encodeURIComponent(id)}${rest}`;

export const webhooksQuestion = {
  key: ['webhooks'],
  ask: () => api<Json<WebhookList>>('GET', '/v1/webhooks').then(({ data }) => data),
};
/** Null when there is none. */
export const webhookQuestion = (id: string) => ({
  key: ['webhooks', id],
  ask: () => orNull(api<Webhook>('GET', at(id))),
});
export const createWebhook = (values: WebhookValues) =>
  api<Json<NewWebhook>>('POST', '/v1/webhooks', values);
export const updateWebhook = (id: string, change: Partial<WebhookValues> & { enabled?: boolean }) =>
  api<Webhook>('PATCH', at(id), change);
/** Gone already, after an answer that was lost or by somebody else, is what they wanted. */
export const removeWebhook = (id: string) => orNull(api('DELETE', at(id)));
export const deliveriesQuestion = (id: string, state: DeliveryState | null) => ({
  key: ['webhooks', id, 'deliveries', state],
  ask: (cursor: string | null) =>
    api<Json<WebhookDeliveries>>('GET', at(id, `/deliveries?${query({ state, cursor })}`)),
});
export const sendTest = (id: string) => api<Delivery>('POST', at(id, '/test'));
export const sendAgain = (id: string, deliveryId: string) =>
  api<Delivery>('POST', at(id, `/deliveries/${encodeURIComponent(deliveryId)}/resend`));
