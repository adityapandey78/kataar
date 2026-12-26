import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DB } from '@/common/db/db.js';
import type { Db } from '@/common/types/db.js';
import { publishedEvent, standingClub } from '@test/fixtures.js';
import {
  type Client,
  createOrganizer,
  createTestApp,
  type Organizer,
  ownerQuery,
  signInWithCode,
  type TestApp,
  uniqueEmail,
  whileValkeyIsAway,
} from '@test/support.js';

/** Whoever waits for Valkey waits for longer than this. */
const NO_WAIT_MS = 10_000;

describe('while Valkey is away (e2e)', () => {
  let t: TestApp;
  let organizer: Organizer;
  let buyer: Client;
  const email = uniqueEmail('buyer');

  beforeAll(async () => {
    // The auth library's own limit is off in tests, and it counts in Valkey
    t = await createTestApp([], { NODE_ENV: 'development' });
    organizer = await createOrganizer(t);
    buyer = await signInWithCode(t, email);
  });
  afterAll(() => t.app.close());

  const statusOf = async (client: Client, method: 'GET' | 'POST', url: string, body?: object) =>
    (await client.request(method, url, { body })).statusCode;

  it(
    'whoever is signed in stays signed in: an organizer at work, and a buyer who buys',
    async () => {
      const { event, venue } = await publishedEvent(organizer.api, standingClub(5));
      const [section] = venue.sections;
      const store = `/v1/store/${organizer.slug}`;

      await whileValkeyIsAway(t, async () => {
        expect(await statusOf(organizer.owner, 'GET', '/v1/events')).toBe(200);
        const session = await buyer.request('GET', '/v1/auth/get-session');
        expect(session.json()).toMatchObject({ user: { email } });
        const hold = await buyer.request('POST', `${store}/events/${event.id}/holds`, {
          body: { generalAdmission: [{ sectionId: section!.id, quantity: 1 }] },
        });
        expect(hold.statusCode).toBe(201);
      });
    },
    NO_WAIT_MS,
  );

  it(
    'a session that is due for more time gets it, and does not end',
    async () => {
      await ownerQuery(
        `update session set expires_at = now() + interval '2 days'
         where user_id = (select id from "user" where email = $1)`,
        [email],
      );
      await whileValkeyIsAway(t, async () => {
        expect(await statusOf(buyer, 'GET', '/v1/auth/get-session')).toBe(200);
      });
      const [row] = await ownerQuery<{ renewed: boolean }>(
        `select expires_at > now() + interval '6 days' as renewed from session
         where user_id = (select id from "user" where email = $1)`,
        [email],
      );
      expect(row).toEqual({ renewed: true });
    },
    NO_WAIT_MS,
  );

  it(
    'nobody signs in, and nobody is told that they signed out while the copy in Valkey would let them in again',
    async () => {
      await whileValkeyIsAway(t, async () => {
        for (const [path, body] of [
          ['email-otp/send-verification-otp', { email, type: 'sign-in' }],
          ['sign-in/email', { email, password: 'a password to guess' }],
          ['sign-out', {}],
        ] as const) {
          const answer = await buyer.request('POST', `/v1/auth/${path}`, { body });
          expect([path, answer.statusCode, answer.json<{ code: string }>().code]).toEqual([
            path,
            503,
            'auth.unavailable',
          ]);
        }
      });
      expect(await statusOf(buyer, 'GET', '/v1/auth/get-session')).toBe(200);

      const { headers } = buyer;
      expect(await statusOf(buyer, 'POST', '/v1/auth/sign-out', {})).toBe(200);
      const stolen = await t.http.inject({ url: '/v1/auth/get-session', headers });
      expect(stolen.json()).toBeNull();
    },
    NO_WAIT_MS,
  );

  it(
    'the API says that it can work, and that Valkey is missing',
    async () => {
      const ready = () => t.http.inject({ url: '/readyz' });
      await whileValkeyIsAway(t, async () => {
        const answer = await ready();
        expect(answer.statusCode).toBe(200);
        expect(answer.json()).toEqual({
          status: 'ok',
          checks: { postgres: true, valkey: false },
        });
      });
      expect((await ready()).json()).toMatchObject({ checks: { valkey: true } });
    },
    NO_WAIT_MS,
  );

  it('the API says that it cannot work without Postgres', async () => {
    vi.spyOn(t.app.get<Db>(DB), 'execute').mockRejectedValueOnce(new Error('terminated'));
    const answer = await t.http.inject({ url: '/readyz' });
    expect(answer.statusCode).toBe(503);
    expect(answer.json()).toMatchObject({ checks: { postgres: false, valkey: true } });
  });
});
