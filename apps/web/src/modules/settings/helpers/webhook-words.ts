import {
  DELIVERY_STATE,
  WEBHOOK_EVENTS,
  WEBHOOK_MESSAGE_TYPE,
  type WebhookEvent,
  type WebhookMessageType,
} from '@kataar/shared';
import type { Delivery, Webhook, WebhookValues } from '@/modules/settings/services/webhooks-api';

export const EVENT_NAMES: Readonly<Record<WebhookMessageType, string>> = {
  [WEBHOOK_MESSAGE_TYPE.BOOKING_CONFIRMED]: 'Booking confirmed',
  [WEBHOOK_MESSAGE_TYPE.BOOKING_CANCELLED]: 'Booking cancelled',
  [WEBHOOK_MESSAGE_TYPE.TEST]: 'Test',
};

/** Something to read. In amber when someone should look into it. */
interface Said {
  text: string;
  alert: boolean;
}

export const withoutScheme = (url: string): string => url.replace(/^https:\/\//, '');
/** Enough to tell one address from another, where a whole one is too long. */
export const hostOf = (url: string): string => new URL(url).host;

export const howItIsDoing = (
  { enabled, lastDelivery }: Webhook,
  when: (iso: string) => string,
): Said => {
  if (!enabled) {
    return { text: 'Off', alert: false };
  }
  if (!lastDelivery) {
    return { text: 'Nothing sent yet.', alert: false };
  }
  const time = when(lastDelivery.triedAt);
  return lastDelivery.state === DELIVERY_STATE.DELIVERED
    ? { text: `Last one delivered ${time}.`, alert: false }
    : { text: `Last one failed ${time}.`, alert: true };
};

export const deliveryWords = ({ state, tries, responseStatus }: Delivery): Said => {
  const answer =
    responseStatus === null ? 'there was no answer' : `the last answer was ${responseStatus}`;
  const counted = tries === 1 ? '1 try' : `${tries} tries`;
  switch (state) {
    case DELIVERY_STATE.WAITING:
      return {
        text: tries === 0 ? 'Waiting to be sent' : `Trying again. ${counted} so far, ${answer}.`,
        alert: false,
      };
    case DELIVERY_STATE.DELIVERED:
      return {
        text: `Delivered, answer ${responseStatus}${tries > 1 ? ` after ${counted}` : ''}`,
        alert: false,
      };
    case DELIVERY_STATE.FAILED:
      return {
        text:
          tries === 0
            ? 'Not sent, because the address was turned off.'
            : `Gave up after ${counted}. ${answer[0]!.toUpperCase()}${answer.slice(1)}.`,
        alert: true,
      };
  }
};

export interface WebhookErrors {
  url?: string;
  events?: string;
}

/** What the form holds, and what is wrong with it. The API has the last word on the address. */
export const readWebhook = (form: FormData): { values: WebhookValues; errors: WebhookErrors } => {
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
