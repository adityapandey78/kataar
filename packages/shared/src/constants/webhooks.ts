/** What an organizer's software can hear about. */
export const WEBHOOK_EVENTS = ['booking.confirmed', 'booking.cancelled'] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

/** A made-up booking, sent when someone asks for it. */
export const WEBHOOK_TEST = 'test';
export const WEBHOOK_MESSAGE_TYPES = [...WEBHOOK_EVENTS, WEBHOOK_TEST] as const;
export type WebhookMessageType = (typeof WEBHOOK_MESSAGE_TYPES)[number];

/** `failed` is given up on: after the last try, or because the address was turned off. */
export const DELIVERY_STATES = ['waiting', 'delivered', 'failed'] as const;
export type DeliveryState = (typeof DELIVERY_STATES)[number];

export const MAX_WEBHOOKS = 10;
/** Tests and repeats still on their way to one address. */
export const MAX_SENT_BY_HAND = 20;
export const MAX_WEBHOOK_URL = 2000;
export const WEBHOOK_RETRY_DAYS = 3;
