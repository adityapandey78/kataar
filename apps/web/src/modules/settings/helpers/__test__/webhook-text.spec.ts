import { describe, expect, it } from 'vitest';
import {
  deliveryStatusText,
  webhookStatusText,
  readWebhookForm,
  removeScheme,
} from '@/modules/settings/helpers/webhook-text';
import type { Delivery, Webhook } from '@/modules/settings/types/services';

const delivery = (part: Partial<Delivery>): Delivery => ({
  id: 'd',
  event: 'test',
  createdAt: '2027-01-10T04:00:00.000Z',
  state: 'waiting',
  tries: 0,
  responseStatus: null,
  ...part,
});
const webhook = (part: Partial<Webhook>): Webhook => ({
  id: 'w',
  url: 'https://a.example.com',
  events: ['booking.confirmed'],
  enabled: true,
  createdAt: '2027-01-10T04:00:00.000Z',
  lastDelivery: null,
  ...part,
});

describe('webhooks in words', () => {
  it.each([
    [{}, 'Waiting to be sent', false],
    [{ tries: 1 }, 'Trying again. 1 try so far, there was no answer.', false],
    [
      { tries: 3, responseStatus: 500 },
      'Trying again. 3 tries so far, the last answer was 500.',
      false,
    ],
    [{ state: 'delivered', tries: 1, responseStatus: 200 }, 'Delivered, answer 200', false],
    [
      { state: 'delivered', tries: 2, responseStatus: 204 },
      'Delivered, answer 204 after 2 tries',
      false,
    ],
    [
      { state: 'failed', tries: 14, responseStatus: 404 },
      'Gave up after 14 tries. The last answer was 404.',
      true,
    ],
    [{ state: 'failed', tries: 14 }, 'Gave up after 14 tries. There was no answer.', true],
    [{ state: 'failed' }, 'Not sent, because the address was turned off.', true],
  ] as [Partial<Delivery>, string, boolean][])('%j', (part, text, needsAttention) => {
    expect(deliveryStatusText(delivery(part))).toEqual({ text, needsAttention });
  });

  it.each([
    [{}, 'Nothing sent yet.', false],
    [{ enabled: false, lastDelivery: { state: 'failed', triedAt: 'x' } }, 'Off', false],
    [{ lastDelivery: { state: 'delivered', triedAt: 'noon' } }, 'Last one delivered noon.', false],
    [{ lastDelivery: { state: 'waiting', triedAt: 'noon' } }, 'Last one failed noon.', true],
  ] as [Partial<Webhook>, string, boolean][])(
    'an address with %j',
    (part, text, needsAttention) => {
      expect(webhookStatusText(webhook(part), (iso) => iso)).toEqual({ text, needsAttention });
    },
  );

  it('reads the form and says what is missing', () => {
    const form = new FormData();
    form.set('url', ' http://a.example.com ');
    expect(readWebhookForm(form).errors).toEqual({
      url: 'Use a full address that starts with https://.',
      events: 'Choose at least one.',
    });
    form.set('url', ' https://a.example.com/x ');
    form.append('events', 'booking.cancelled');
    expect(readWebhookForm(form)).toEqual({
      values: { url: 'https://a.example.com/x', events: ['booking.cancelled'] },
      errors: {},
    });
    expect(removeScheme('https://a.example.com/x')).toBe('a.example.com/x');
  });
});
