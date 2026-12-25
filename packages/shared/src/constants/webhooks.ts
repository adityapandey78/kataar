import { valuesOf } from '../helpers/values-of.ts';
import type { ValueOf } from '../types/helpers.ts';

/** What an organizer's software can hear about. */
export const WEBHOOK_EVENT = {
  BOOKING_CONFIRMED: 'booking.confirmed',
  BOOKING_CANCELLED: 'booking.cancelled',
} as const;
export type WebhookEvent = ValueOf<typeof WEBHOOK_EVENT>;
export const WEBHOOK_EVENTS = valuesOf(WEBHOOK_EVENT);

/** A made-up booking, sent when someone asks for it. */
export const WEBHOOK_TEST = 'test';
export const WEBHOOK_MESSAGE_TYPE = { ...WEBHOOK_EVENT, TEST: WEBHOOK_TEST } as const;
export type WebhookMessageType = ValueOf<typeof WEBHOOK_MESSAGE_TYPE>;
export const WEBHOOK_MESSAGE_TYPES = valuesOf(WEBHOOK_MESSAGE_TYPE);

/** `failed` is given up on: after the last try, or because the address was turned off. */
export const DELIVERY_STATE = {
  WAITING: 'waiting',
  DELIVERED: 'delivered',
  FAILED: 'failed',
} as const;
export type DeliveryState = ValueOf<typeof DELIVERY_STATE>;
export const DELIVERY_STATES = valuesOf(DELIVERY_STATE);

export const MAX_WEBHOOKS = 10;
/** Tests and repeats still on their way to one address. */
export const MAX_SENT_BY_HAND = 20;
export const MAX_WEBHOOK_URL = 2000;
export const WEBHOOK_RETRY_DAYS = 3;
