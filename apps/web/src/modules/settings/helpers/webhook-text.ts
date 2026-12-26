import {
  DELIVERY_STATE,
  WEBHOOK_EVENTS,
  WEBHOOK_MESSAGE_TYPE,
  type WebhookEvent,
  type WebhookMessageType,
} from '@kataar/shared';
import { capitalize } from '@/common/helpers/format';
import type { StatusText, WebhookErrors } from '@/modules/settings/types/helpers';
import type { Delivery, Webhook, WebhookValues } from '@/modules/settings/types/services';

export const WEBHOOK_EVENT_NAMES: Readonly<Record<WebhookMessageType, string>> = {
  [WEBHOOK_MESSAGE_TYPE.BOOKING_CONFIRMED]: 'Booking confirmed',
  [WEBHOOK_MESSAGE_TYPE.BOOKING_CANCELLED]: 'Booking cancelled',
  [WEBHOOK_MESSAGE_TYPE.TEST]: 'Test',
};

export const removeScheme = (url: string): string => url.replace(/^https:\/\//, '');
/** Enough to tell one address from another, where a whole one is too long. */
export const getHost = (url: string): string => new URL(url).host;

export const webhookStatusText = (
  { enabled, lastDelivery }: Webhook,
  formatTime: (iso: string) => string,
): StatusText => {
  if (!enabled) {
    return { text: 'Off', needsAttention: false };
  }
  if (!lastDelivery) {
    return { text: 'Nothing sent yet.', needsAttention: false };
  }
  const time = formatTime(lastDelivery.triedAt);
  return lastDelivery.state === DELIVERY_STATE.DELIVERED
    ? { text: `Last one delivered ${time}.`, needsAttention: false }
    : { text: `Last one failed ${time}.`, needsAttention: true };
};

export const deliveryStatusText = ({ state, tries, responseStatus }: Delivery): StatusText => {
  const answer =
    responseStatus === null ? 'there was no answer' : `the last answer was ${responseStatus}`;
  const triesText = tries === 1 ? '1 try' : `${tries} tries`;
  switch (state) {
    case DELIVERY_STATE.WAITING:
      return {
        text: tries === 0 ? 'Waiting to be sent' : `Trying again. ${triesText} so far, ${answer}.`,
        needsAttention: false,
      };
    case DELIVERY_STATE.DELIVERED:
      return {
        text: `Delivered, answer ${responseStatus}${tries > 1 ? ` after ${triesText}` : ''}`,
        needsAttention: false,
      };
    case DELIVERY_STATE.FAILED:
      return {
        text:
          tries === 0
            ? 'Not sent, because the address was turned off.'
            : `Gave up after ${triesText}. ${capitalize(answer)}.`,
        needsAttention: true,
      };
  }
};

export const readWebhookForm = (
  form: FormData,
): { values: WebhookValues; errors: WebhookErrors } => {
  const url = String(form.get('url') ?? '').trim();
  const events = form
    .getAll('events')
    .filter((event): event is WebhookEvent => WEBHOOK_EVENTS.some((known) => known === event));
  return {
    values: { url, events },
    errors: {
      // Not `URL.parse`, which Safari has only since version 18
      ...(!(URL.canParse(url) && new URL(url).protocol === 'https:') && {
        url: 'Use a full address that starts with https://.',
      }),
      ...(events.length === 0 && { events: 'Choose at least one.' }),
    },
  };
};
