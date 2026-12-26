import type { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ADMISSION_HEADER,
  CHECK_HEADER,
  CHECK_REQUIRED,
  type FairnessReport,
  type Json,
  importTokenKey,
  roomKeys,
  signToken,
} from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { FAKE_TURNSTILE, FakeTurnstile, solvedCheck } from '@test/fakes/turnstile.js';
import { type PublishedEvent, publishedEvent, standingClub } from '@test/fixtures.js';
import {
  type Client,
  createOrganizer,
  createTestApp,
  inviteMember,
  type Organizer,
  ownerQuery,
  signInWithCode,
  type TestApp,
  testEnv,
} from '@test/support.js';

const places = ({ venue }: PublishedEvent, quantity = 1) => ({
  generalAdmission: [{ sectionId: venue.sections[0]!.id, quantity }],
});
const solved = (): Record<string, string> => ({ [CHECK_HEADER]: solvedCheck() });

describe('the check for bots', () => {
  let t: TestApp;
  let turnstile: FakeTurnstile;
  let organizer: Organizer;
  let buyer: Client;

  beforeAll(async () => {
    turnstile = await FakeTurnstile.start();
    // A database of its own, as every API process reports every room it finds
    t = await createTestApp([], { ...turnstile.env, VALKEY_URL: `${testEnv().VALKEY_URL}/2` });
    organizer = await createOrganizer(t, 'shield');
  });
  afterAll(async () => {
    await t.app.close();
    await turnstile.close();
  });
  beforeEach(async () => {
    turnstile.trouble = null;
    buyer = await signInWithCode(t);
  });

  const club = (capacity: number, settings: Record<string, unknown> = {}, price = 0) =>
    publishedEvent(organizer.api, standingClub(capacity), settings, price);
  const hold = (
    by: Client,
    show: PublishedEvent,
    { quantity = 1, headers = {} }: { quantity?: number; headers?: Record<string, string> } = {},
  ) =>
    by.request('POST', `/v1/store/${organizer.slug}/events/${show.event.id}/holds`, {
      body: places(show, quantity),
      headers,
    });
  const join = (by: Client, { event }: PublishedEvent, headers: Record<string, string> = {}) =>
    by.request('POST', `/v1/store/${organizer.slug}/events/${event.id}/room-pass`, { headers });
  const fairness = async ({ event }: PublishedEvent, api = organizer.api) =>
    (await api('GET', `/v1/events/${event.id}/fairness`)).json<Json<FairnessReport>>();

  it('stands before a hold, and the same request goes through once it is solved', async () => {
    const show = await club(10);
    const withTenant = vi.spyOn(t.app.get(TenantDb), 'withTenant');
    const refused = await hold(buyer, show);
    const transactions = withTenant.mock.calls.filter(
      ([orgId]) => orgId === organizer.orgId,
    ).length;
    withTenant.mockRestore();
    expect(refused.json()).toMatchObject({
      statusCode: 422,
      code: CHECK_REQUIRED,
      details: {
        siteKey: FAKE_TURNSTILE.siteKey,
        script: `${turnstile.url}/api.js?render=explicit`,
      },
    });
    expect(transactions).toBe(0);

    const headers = { 'idempotency-key': 'one-hold' };
    expect((await hold(buyer, show, { headers })).json()).toMatchObject({ code: CHECK_REQUIRED });
    const held = await hold(buyer, show, { headers: { ...headers, ...solved() } });
    expect(held.statusCode).toBe(201);
    // Known for an hour, whatever they do for this event
    const { id } = held.json<{ id: string }>();
    expect(
      (await buyer.request('DELETE', `/v1/store/${organizer.slug}/holds/${id}`)).statusCode,
    ).toBeLessThan(300);
    expect((await hold(buyer, show)).statusCode).toBe(201);
  });

  it('stands before the queue, and not again before the hold of whoever waited', async () => {
    const show = await club(10, { waitingRoom: true });
    expect((await join(buyer, show)).json()).toMatchObject({ code: CHECK_REQUIRED });
    expect((await join(buyer, show, solved())).statusCode).toBeLessThan(300);

    const waited = await signInWithCode(t);
    const { user } = (await waited.request('GET', '/v1/auth/get-session')).json<{
      user: { id: string };
    }>();
    const until = t.clock.now().getTime() + 60_000;
    const admission = await signToken(await importTokenKey(testEnv().GATE_SECRET), {
      purpose: 'admission',
      eventId: show.event.id,
      buyerId: user.id,
      number: null,
      until,
    });
    expect(
      (await hold(waited, show, { headers: { [ADMISSION_HEADER]: admission } })).statusCode,
    ).toBe(201);
  });

  it('stands before "Tell me if tickets come back", or many accounts could fill the front of that queue', async () => {
    const show = await club(1);
    expect(
      (await organizer.api('POST', `/v1/events/${show.event.id}/holds`, places(show))).statusCode,
    ).toBe(201);
    const wait = (headers: Record<string, string> = {}) =>
      buyer.request('PUT', `/v1/account/waits/${show.event.id}`, { headers });
    expect((await wait()).json()).toMatchObject({ statusCode: 422, code: CHECK_REQUIRED });
    expect((await buyer.request('GET', '/v1/account/wishes')).json()).toMatchObject({ waits: [] });
    expect((await wait(solved())).statusCode).toBe(204);
    // What is only for themselves costs nobody anything
    const someoneElse = await signInWithCode(t);
    expect(
      (await someoneElse.request('PUT', `/v1/account/saved/${show.event.id}`)).statusCode,
    ).toBe(204);
  });

  it('is not for the box office or an API key', async () => {
    const show = await club(10);
    const url = `/v1/events/${show.event.id}/holds`;
    expect((await organizer.api('POST', url, places(show))).statusCode).toBe(201);
    expect((await organizer.owner.request('POST', url, { body: places(show) })).statusCode).toBe(
      201,
    );
    expect((await fairness(show)).check).toBeNull();
  });

  it('lets buyers in while Cloudflare is down, and tells the organizer how many', async () => {
    const show = await club(10);
    turnstile.trouble = 'broken';
    // Until ten seconds are over it may be one question that went wrong
    expect((await hold(buyer, show, { headers: solved() })).json()).toMatchObject({
      statusCode: 503,
      code: 'shield.check_busy',
    });
    t.clock.advance(11);
    expect((await hold(buyer, show, { headers: solved() })).statusCode).toBe(201);
    expect((await fairness(show)).check).toEqual({ asked: 1, through: 1, unchecked: 1 });
  });

  const crowd = (size: number) =>
    Promise.all(Array.from({ length: size }, () => signInWithCode(t)));

  it('keeps a flood of bot accounts from the tickets, and the people get theirs', async () => {
    const limit = 2;
    const show = await club(20, { maxTicketsPerHold: limit, maxTicketsPerPerson: limit });
    const lazyBots = await crowd(15);
    const payingBots = await crowd(3);
    const people = await crowd(5);
    const shared = solved();
    const cheats: Record<string, string>[] = [{}, { [CHECK_HEADER]: 'made-up' }, shared];
    /** Asks ten times at once, and claims whatever it gets. */
    const grab = async (bot: Client, headers: () => Record<string, string>) => {
      const answers = await Promise.all(
        Array.from({ length: 10 }, () => hold(bot, show, { quantity: limit, headers: headers() })),
      );
      for (const answer of answers.filter(({ statusCode }) => statusCode === 201)) {
        await bot.request(
          'POST',
          `/v1/store/${organizer.slug}/holds/${answer.json<{ id: string }>().id}/claim`,
        );
      }
      return (await bot.request('GET', `/v1/store/${organizer.slug}/tickets`)).json<{
        tickets: unknown[];
      }>().tickets.length;
    };

    // Without a check, with a made-up one, or all with the one that somebody solved for them
    const caught = await Promise.all(
      lazyBots.map((bot, i) => grab(bot, () => cheats[i % cheats.length]!)),
    );
    expect(caught.filter(Boolean)).toEqual([limit]);
    // Whoever pays for a check of each account is still held to the limit
    expect(await Promise.all(payingBots.map((bot) => grab(bot, solved)))).toEqual([
      limit,
      limit,
      limit,
    ]);
    expect(await Promise.all(people.map((person) => grab(person, solved)))).toEqual(
      people.map(() => limit),
    );

    const report = await fairness(show);
    expect(report.byTickets).toEqual([{ tickets: limit, buyers: 9 }]);
    // A close guess: now and then two of so few people are counted as one
    const { asked, through, unchecked } = report.check!;
    expect([Math.abs(asked - 23) <= 2, Math.abs(through - 9) <= 1, unchecked]).toEqual([
      true,
      true,
      0,
    ]);
  });

  describe('the fairness report', () => {
    it('counts tickets that stand by buyer, without the box office, and brings the waits from the gate', async () => {
      const show = await club(50, { maxTicketsPerHold: 4 });
      expect(await fairness(show)).toMatchObject({ byTickets: [], check: null, waits: null });

      const claim = async (by: Client, quantity: number, headers = {}) => {
        const { id } = (await hold(by, show, { quantity, headers })).json<{ id: string }>();
        expect(
          (await by.request('POST', `/v1/store/${organizer.slug}/holds/${id}/claim`)).statusCode,
        ).toBe(201);
        return id;
      };
      const [ravi, asha, meera] = [
        await signInWithCode(t),
        await signInWithCode(t),
        await signInWithCode(t),
      ];
      await claim(buyer, 1, solved());
      await claim(ravi, 1, solved());
      await claim(ravi, 2);
      await claim(asha, 1, solved());
      await ownerQuery('update bookings set cancelled_at = now() where hold_id = $1', [
        await claim(meera, 1, solved()),
      ]);
      const boxOffice = await organizer.api(
        'POST',
        `/v1/events/${show.event.id}/holds`,
        places(show, 4),
      );
      expect(
        (await organizer.api('POST', `/v1/holds/${boxOffice.json<{ id: string }>().id}/confirm`))
          .statusCode,
      ).toBe(200);
      expect((await hold(asha, show, { quantity: 2 })).statusCode).toBe(201);
      await t.app.get<Redis>(VALKEY).hset(roomKeys(show.event.id).waits, { 12: 3, 0: 40, 2: 7 });

      expect(await fairness(show)).toMatchObject({
        byTickets: [
          { tickets: 1, buyers: 2 },
          { tickets: 3, buyers: 1 },
        ],
        check: { asked: 4, through: 4, unchecked: 0 },
        waits: [
          { minutes: 0, people: 40 },
          { minutes: 2, people: 7 },
          { minutes: 12, people: 3 },
        ],
      });
    });

    it('is for the whole team, and not for another organization', async () => {
      const show = await club(10);
      const url = `/v1/events/${show.event.id}/fairness`;
      const staff = await inviteMember(t, organizer);
      expect((await staff.request('GET', url)).statusCode).toBe(200);
      const rival = await createOrganizer(t, 'rival');
      expect((await rival.api('GET', url)).statusCode).toBe(404);
      expect((await buyer.request('GET', url)).statusCode).toBe(403);
    });
  });
});
