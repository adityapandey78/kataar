import type { FastifyInstance, InjectOptions } from 'fastify';
import type { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { standingClub } from '@test/fixtures.js';
import { createOrganizer, createTestApp, type Organizer, type TestApp } from '@test/support.js';

/** A different documentation-range address for each use: every test counts from zero (Valkey is fresh per run). */
let addressesUsed = 0;
const clientAddress = () => `203.0.113.${++addressesUsed}`;

const anotherKeyOf = async (organizer: Organizer): Promise<string> => {
  return (
    await organizer.owner.request('POST', '/v1/api-keys', { body: { name: 'second' } })
  ).json<{ key: string }>().key;
};

describe('HTTP protections (e2e)', () => {
  let testApp: TestApp;
  /** The same app, asked from a new address each time: signing up an organizer takes more requests than one address has. */
  let fromAnywhere: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp([], {
      RATE_LIMIT_PER_MINUTE: 3,
      TRUSTED_PROXIES: ['10.0.0.0/8'],
    });
    const inject = (request: InjectOptions) =>
      testApp.http.inject({ remoteAddress: clientAddress(), ...request });
    fromAnywhere = { ...testApp, http: { inject } as FastifyInstance };
  });

  afterAll(() => testApp.app.close());

  const statusFrom = async (remoteAddress: string) =>
    (await testApp.http.inject({ method: 'GET', url: '/v1/me', remoteAddress })).statusCode;
  const askWithKey = (apiKey: string, remoteAddress: string) =>
    testApp.http.inject({
      method: 'GET',
      url: '/v1/me',
      remoteAddress,
      headers: { authorization: `Bearer ${apiKey}` },
    });

  it('sends security headers on successful and failed responses', async () => {
    for (const url of ['/healthz', '/v1/me']) {
      const res = await testApp.http.inject({ method: 'GET', url, remoteAddress: clientAddress() });
      expect(res.headers).toMatchObject({
        'x-content-type-options': 'nosniff',
        'x-frame-options': 'DENY',
      });
    }
  });

  it('answers 429 with Retry-After once one address passes its per-minute limit', async () => {
    const remoteAddress = clientAddress();
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      statuses.push(
        (await testApp.http.inject({ method: 'GET', url: '/v1/me', remoteAddress })).statusCode,
      );
    }

    expect(statuses).toEqual([401, 401, 401, 429]);
    const limited = await testApp.http.inject({ method: 'GET', url: '/v1/me', remoteAddress });
    expect(limited.json()).toMatchObject({ statusCode: 429, code: 'rate_limited' });
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('never rate limits health checks, which load balancers call constantly', async () => {
    const remoteAddress = clientAddress();
    for (let i = 0; i < 6; i++) {
      expect(
        (await testApp.http.inject({ method: 'GET', url: '/healthz', remoteAddress })).statusCode,
      ).toBe(200);
      expect(
        (await testApp.http.inject({ method: 'GET', url: `/healthz?probe=${i}`, remoteAddress }))
          .statusCode,
      ).toBe(200);
    }
  });

  it('never rate limits payment webhooks, which arrive from a few provider addresses at sale speed', async () => {
    const remoteAddress = clientAddress();
    for (let i = 0; i < 6; i++) {
      const res = await testApp.http.inject({
        method: 'POST',
        url: '/v1/webhooks/razorpay',
        payload: {},
        remoteAddress,
      });
      // No provider is configured here, so the route answers 404; what matters is that it is never 429.
      expect(res.statusCode).toBe(404);
    }
  });

  it("limits organizers' own webhook routes, which only share their address with the payment ones", async () => {
    const remoteAddress = clientAddress();
    const ask = () =>
      testApp.http.inject({
        method: 'POST',
        url: '/v1/webhooks/0197b7a2-0000-7000-8000-000000000000/test',
        remoteAddress,
      });
    for (let i = 0; i < 3; i++) {
      expect((await ask()).statusCode).toBe(401);
    }
    expect((await ask()).statusCode).toBe(429);
  });

  it('counts all addresses of one IPv6 network as one client, and the next network as another', async () => {
    for (const address of [
      '2001:db8:0:1::1',
      '2001:db8:0:1::2',
      '2001:db8:0:1:aaaa:bbbb:cccc:dddd',
    ]) {
      expect(await statusFrom(address)).toBe(401);
    }
    expect(await statusFrom('2001:db8:0:1::4')).toBe(429);
    expect(await statusFrom('2001:db8:0:2::1')).toBe(401);
  });

  it('counts an API key across all addresses it is used from, and does not slow another key of the same organization', async () => {
    const organizer = await createOrganizer(fromAnywhere);
    for (let i = 0; i < 3; i++) {
      expect((await askWithKey(organizer.apiKey, clientAddress())).statusCode).toBe(200);
    }

    const refused = await askWithKey(organizer.apiKey, clientAddress());
    expect(refused.statusCode).toBe(429);
    expect(refused.json()).toEqual({
      statusCode: 429,
      code: 'rate_limited',
      message: expect.stringContaining('API key'),
    });
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);

    expect((await askWithKey(await anotherKeyOf(organizer), clientAddress())).statusCode).toBe(200);
  });

  it('does not store a refusal: a change sent again with the same Idempotency-Key, as the SDK does, then runs', async () => {
    const { apiKey } = await createOrganizer(fromAnywhere);
    const { keyId } = (await askWithKey(apiKey, clientAddress())).json<{
      principal: { keyId: string };
    }>().principal;
    for (let i = 0; i < 2; i++) {
      await askWithKey(apiKey, clientAddress());
    }
    const addVenue = async () => {
      const headers = { authorization: `Bearer ${apiKey}`, 'idempotency-key': 'venue-1' };
      return (
        await testApp.http.inject({
          method: 'POST',
          url: '/v1/venues',
          payload: standingClub(5),
          headers,
          remoteAddress: clientAddress(),
        })
      ).statusCode;
    };

    expect(await addVenue()).toBe(429);
    await testApp.app.get<Redis>(VALKEY).del(`ratelimit:key:${keyId}`); // the minute is over
    expect(await addVenue()).toBe(201);
  });

  it('gives no more to one address that spreads its requests over many keys', async () => {
    const organizer = await createOrganizer(fromAnywhere);
    const keys = [organizer.apiKey, await anotherKeyOf(organizer)];
    const remoteAddress = clientAddress();
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      statuses.push((await askWithKey(keys[i % 2] ?? '', remoteAddress)).statusCode);
    }

    expect(statuses).toEqual([200, 200, 200, 429]);
  });

  it('lets everyone through, without a wait, while Valkey cannot be reached', async () => {
    const { apiKey } = await createOrganizer(fromAnywhere);
    const remoteAddress = clientAddress();
    const valkey = testApp.app.get<Redis>(VALKEY);
    const { port } = valkey.options;
    valkey.options.port = 1; // nothing listens there, so the client keeps trying to reconnect, as in an outage
    valkey.disconnect(true);
    try {
      for (let i = 0; i < 6; i++) {
        expect((await askWithKey(apiKey, remoteAddress)).statusCode).toBe(200);
      }
    } finally {
      valkey.options.port = port;
      valkey.disconnect();
      await valkey.connect();
    }
    // Waiting for a reconnect at every check would take far longer than this: 13 to 15 seconds each
  }, 30_000);

  const statusesOf = async (requests: { remoteAddress: string; forwardedFor: string }[]) => {
    const statuses: number[] = [];
    for (const { remoteAddress, forwardedFor } of requests) {
      const headers = { 'x-forwarded-for': forwardedFor };
      const request = { method: 'GET', url: '/v1/me', remoteAddress, headers } as const;
      statuses.push((await testApp.http.inject(request)).statusCode);
    }
    return statuses;
  };

  it('counts each visitor behind a load balancer for themselves, also when the website asks for them', async () => {
    const visitors = Array.from({ length: 5 }, clientAddress);
    expect(
      await statusesOf(
        visitors.map((forwardedFor) => ({ remoteAddress: '10.0.0.1', forwardedFor })),
      ),
    ).toEqual([401, 401, 401, 401, 401]);

    const [visitor] = visitors;
    const throughWebsite = { remoteAddress: '10.0.0.1', forwardedFor: `${visitor}, 10.0.0.2` };
    expect(await statusesOf([throughWebsite, throughWebsite, throughWebsite])).toEqual([
      401, 401, 429,
    ]);
  });

  it('does not believe an address that a visitor made up', async () => {
    const visitor = clientAddress();
    expect(
      await statusesOf(
        ['198.51.100.1', '198.51.100.2', '198.51.100.3', '10.9.9.9'].map((madeUp) => ({
          remoteAddress: '10.0.0.1',
          forwardedFor: `${madeUp}, ${visitor}`,
        })),
      ),
    ).toEqual([401, 401, 401, 429]);

    const pastTheBalancer = clientAddress();
    expect(
      await statusesOf(
        [1, 2, 3, 4].map((last) => ({
          remoteAddress: pastTheBalancer,
          forwardedFor: `198.51.100.1${last}`,
        })),
      ),
    ).toEqual([401, 401, 401, 429]);
  });
});
