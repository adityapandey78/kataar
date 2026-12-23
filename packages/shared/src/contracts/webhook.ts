import type { DeliveryState, WebhookEvent, WebhookMessageType } from '../constants/webhooks.ts';

export interface WebhookView {
  id: string;
  url: string;
  events: WebhookEvent[];
  enabled: boolean;
  createdAt: Date;
  /** The newest message that was tried at least once. */
  lastDelivery: { state: DeliveryState; triedAt: Date } | null;
}

export interface WebhookList {
  data: WebhookView[];
}

export interface NewWebhook extends WebhookView {
  /** Shown only here. Checks that a message is from Kataar, as described on standardwebhooks.com. */
  secret: string;
}

export interface WebhookDelivery {
  id: string;
  event: WebhookMessageType;
  createdAt: Date;
  state: DeliveryState;
  tries: number;
  /** Null when there was no answer. */
  responseStatus: number | null;
}

export interface WebhookDeliveries {
  data: WebhookDelivery[];
  nextCursor: string | null;
}

/** What is sent to the address, as JSON. */
export interface WebhookMessage {
  /** The same for every try and every "Send again", so it tells a repeat from something new. */
  id: string;
  type: WebhookMessageType;
  /** When it happened. */
  createdAt: Date;
  data: {
    bookingId: string;
    /** For `GET /v1/orders/:id`, which has the buyer and the tickets. */
    orderId: string;
    eventId: string;
    ticketCount: number;
    totalMinor: number;
    currency: string;
  };
}
