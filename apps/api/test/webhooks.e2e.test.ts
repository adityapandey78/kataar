import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  AuditLog,
  Json,
  NewWebhook,
  WebhookDeliveries,
  WebhookDelivery,
  WebhookList,
  WebhookView,
} from '@kataar/shared';
import {
  createOrganizer,
  createTestApp,
  inviteMember,
  type Organizer,
  type TestApp,
} from '@test/support.js';

const HOOK = { url: 'https://hooks.example.com/kataar?token=t0p', events: ['booking.confirmed'] };
const NOBODY = '0197b7a2-0000-7000-8000-000000000000';

describe('webhook addresses (e2e)', () => {
  let t: TestApp;
  let seller: Organizer;

  const add = async (body: object = HOOK, who = seller) =>
    (await who.owner.request('POST', '/v1/webhooks', { body })).json<Json<NewWebhook>>();
  const at = <T>(path: string, who = seller) =>
    who.owner.request('GET', `/v1/webhooks${path}`).then((res) => res.json<Json<T>>());

  beforeAll(async () => {
    t = await createTestApp();
    seller = await createOrganizer(t, 'hooks');
  });
  afterAll(() => t.app.close());

  it('adds an address and shows its secret once', async () => {
    const { secret, ...webhook } = await add();
    expect(secret).toMatch(/^whsec_/);
    expect(webhook).toMatchObject({ ...HOOK, enabled: true, lastDelivery: null });
    expect(await at<WebhookView>(`/${webhook.id}`)).toEqual(webhook);
    expect((await at<WebhookList>('')).data).toContainEqual(webhook);
  });

  it.each([
    [{ ...HOOK, url: 'http://hooks.example.com' }, 422],
    [{ ...HOOK, url: 'https://169.254.169.254/latest' }, 422],
    [{ ...HOOK, url: `https://example.com/${'x'.repeat(2000)}` }, 400],
    [{ ...HOOK, events: [] }, 400],
    [{ ...HOOK, events: ['test'] }, 400],
  ])('refuses %j', async (body, status) => {
    expect((await seller.owner.request('POST', '/v1/webhooks', { body })).statusCode).toBe(status);
  });

  it('changes, turns off, turns on and removes an address, and writes each down without its path', async () => {
    const store = await createOrganizer(t, 'changer');
    const { id } = await add(HOOK, store);
    const patch = (body: object) => store.owner.request('PATCH', `/v1/webhooks/${id}`, { body });
    expect(
      (await patch({ url: 'https://other.example.com/x', events: ['booking.cancelled'] })).json(),
    ).toMatchObject({ url: 'https://other.example.com/x', events: ['booking.cancelled'] });
    expect((await patch({ url: 'https://10.0.0.1' })).statusCode).toBe(422);
    expect((await patch({ enabled: true })).statusCode).toBe(200); // already on
    expect((await patch({ enabled: false })).json()).toMatchObject({ enabled: false });
    expect((await patch({ enabled: true })).json()).toMatchObject({ enabled: true });
    expect((await store.owner.request('DELETE', `/v1/webhooks/${id}`)).statusCode).toBe(204);
    expect((await patch({ enabled: true })).statusCode).toBe(404);

    const { data } = (await store.owner.request('GET', '/v1/audit-events?kind=developers')).json<
      Json<AuditLog>
    >();
    const written = data.filter(({ target }) => target?.id === id);
    expect(written.map(({ action }) => action)).toEqual([
      'webhook.removed',
      'webhook.turned_on',
      'webhook.turned_off',
      'webhook.updated',
      'webhook.created',
    ]);
    expect(written.at(-1)?.metadata).toEqual({ host: 'hooks.example.com' });
  });

  it('gives up what is waiting when an address is turned off, and sends nothing by hand while it is', async () => {
    const { id } = await add();
    const test = (await seller.owner.request('POST', `/v1/webhooks/${id}/test`)).json<
      Json<WebhookDelivery>
    >();
    expect(test).toMatchObject({ event: 'test', state: 'waiting', tries: 0, responseStatus: null });
    const resend = () =>
      seller.owner.request('POST', `/v1/webhooks/${id}/deliveries/${test.id}/resend`);
    expect((await resend()).json()).toMatchObject({ code: 'webhook.still_sending' });

    await seller.owner.request('PATCH', `/v1/webhooks/${id}`, { body: { enabled: false } });
    expect((await at<WebhookDeliveries>(`/${id}/deliveries?state=failed`)).data).toMatchObject([
      { id: test.id, tries: 0 },
    ]);
    expect((await seller.owner.request('POST', `/v1/webhooks/${id}/test`)).json()).toMatchObject({
      code: 'webhook.off',
    });
    expect((await resend()).json()).toMatchObject({ code: 'webhook.off' });

    await seller.owner.request('PATCH', `/v1/webhooks/${id}`, { body: { enabled: true } });
    expect((await resend()).json()).toMatchObject({ event: 'test', state: 'waiting' });
  });

  it('lists deliveries newest first, page by page', async () => {
    const { id } = await add();
    const sent: string[] = [];
    for (let i = 0; i < 3; i++) {
      sent.unshift(
        (await seller.owner.request('POST', `/v1/webhooks/${id}/test`)).json<{ id: string }>().id,
      );
    }
    const first = await at<WebhookDeliveries>(`/${id}/deliveries?limit=2`);
    const second = await at<WebhookDeliveries>(
      `/${id}/deliveries?limit=2&cursor=${first.nextCursor}`,
    );
    expect([...first.data, ...second.data].map((delivery) => delivery.id)).toEqual(sent);
    expect(second.nextCursor).toBeNull();
  });

  it('is for owners and admins, not for keys, other roles or other organizations', async () => {
    const { id } = await add();
    expect((await seller.api('GET', '/v1/webhooks')).statusCode).toBe(403);
    const support = await inviteMember(t, seller, 'support');
    expect((await support.request('POST', '/v1/webhooks', { body: HOOK })).statusCode).toBe(403);
    const stranger = await createOrganizer(t, 'stranger');
    for (const [method, path] of [
      ['GET', ''],
      ['PATCH', ''],
      ['DELETE', ''],
      ['GET', '/deliveries'],
      ['POST', '/test'],
      ['POST', `/deliveries/${NOBODY}/resend`],
    ] as const) {
      const [url, body] = [`/v1/webhooks/${id}${path}`, method === 'PATCH' ? {} : undefined];
      expect((await stranger.owner.request(method, url, { body })).statusCode).toBe(404);
      expect((await support.request(method, url, { body })).statusCode).toBe(403);
      expect((await seller.api(method, url, body)).statusCode).toBe(403);
    }
  });

  it('stops at twenty messages by hand while they are still on their way, also when asked at once', async () => {
    const { id } = await add();
    const statuses = await Promise.all(
      Array.from(
        { length: 22 },
        async () => (await seller.owner.request('POST', `/v1/webhooks/${id}/test`)).statusCode,
      ),
    );
    expect(statuses.filter((status) => status === 201)).toHaveLength(20);
    expect((await seller.owner.request('POST', `/v1/webhooks/${id}/test`)).json()).toMatchObject({
      code: 'webhook.too_many_waiting',
    });
  });

  it('stops at ten addresses, also when they are added at once', async () => {
    const store = await createOrganizer(t, 'many');
    await Promise.all(Array.from({ length: 13 }, () => add(HOOK, store)));
    expect((await at<WebhookList>('', store)).data).toHaveLength(10);
    expect(await add(HOOK, store)).toMatchObject({ code: 'webhook.too_many' });
  });
});
