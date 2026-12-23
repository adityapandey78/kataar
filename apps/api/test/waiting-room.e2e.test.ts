import type { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMISSION_HEADER, ADMISSION_MS, noteKey, readNote, type RoomEvent, roomKeys, type RoomPass, ROOMS_KEY, signNote } from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { HoldSpeed } from '@/modules/inventory/services/hold-speed.js';
import { InventoryService } from '@/modules/inventory/services/inventory.service.js';
import { RoomsService } from '@/modules/rooms/services/rooms.service.js';
import { type PublishedEvent, publishedEvent } from '@test/fixtures.js';
import { type Client, createOrganizer, createTestApp, type Organizer, signInWithCode, type TestApp, testEnv } from '@test/support.js';

const HOUR = 3600;
const floor = ({ venue }: PublishedEvent) => ({ generalAdmission: [{ sectionId: venue.sections[1]!.id, quantity: 1 }] });
/** Whose turn it is to report the room, and until when. */
const reporter = ({ event }: PublishedEvent) => `room:{${event.id}}:reporter`;

describe('waiting room', () => {
  let t: TestApp;
  let organizer: Organizer;
  let buyer: Client;
  let buyerId: string;
  let valkey: Redis;
  let key: Awaited<ReturnType<typeof noteKey>>;

  beforeAll(async () => {
    // A database of its own: every API process reports every room it finds, each test file with its own clock
    t = await createTestApp([], { VALKEY_URL: `${testEnv().VALKEY_URL}/1` });
    organizer = await createOrganizer(t, 'rooms');
    valkey = t.app.get<Redis>(VALKEY);
    key = await noteKey(testEnv().GATE_SECRET);
  });
  afterAll(() => t.app.close());
  beforeEach(async () => {
    buyer = await signInWithCode(t);
    buyerId = (await buyer.request('GET', '/v1/auth/get-session')).json<{ user: { id: string } }>().user.id;
  });

  const inHours = (hours: number) => new Date(t.clock.now().getTime() + hours * HOUR * 1000).toISOString();
  const withRoom = (change: object = {}, price?: number) => publishedEvent(organizer.api, undefined, { waitingRoom: true, startsAt: inHours(48), ...change }, price);
  const hold = (show: PublishedEvent, admission?: string, headers: object = {}) =>
    buyer.request('POST', `/v1/store/${organizer.slug}/events/${show.event.id}/holds`, { body: floor(show), headers: { ...headers, ...(admission && { [ADMISSION_HEADER]: admission }) } });
  const passFor = ({ event }: PublishedEvent, by = buyer, store = organizer.slug) => by.request('POST', `/v1/store/${store}/events/${event.id}/room-pass`);
  const sign = (eventId: string, change: object = {}) =>
    signNote(key, { purpose: 'admission', eventId, buyerId, number: null, until: t.clock.now().getTime() + 60_000, ...change });
  const reported = async ({ event }: PublishedEvent) => JSON.parse((await valkey.get(roomKeys(event.id).event)) ?? 'null') as RoomEvent | null;
  /** Reports at once instead of when it is due, until the gate is told this. */
  const expectReport = (show: PublishedEvent, expected: Partial<RoomEvent>) =>
    expect
      .poll(
        async () => {
          await valkey.del(reporter(show));
          await t.app.get(RoomsService).reportAll();
          return reported(show);
        },
        { timeout: 20_000 },
      )
      .toMatchObject(expected);

  it('sells to buyers from the opening time on, and to the organizer before it', async () => {
    const show = await publishedEvent(organizer.api, undefined, { startsAt: inHours(48), salesOpenAt: inHours(1) });
    const early = await hold(show);
    expect([early.statusCode, early.json<{ code: string }>().code]).toEqual([409, 'hold.sales_not_open']);
    expect((await organizer.api('POST', `/v1/events/${show.event.id}/holds`, floor(show))).statusCode).toBe(201);
    t.clock.advance(HOUR);
    expect((await hold(show)).statusCode).toBe(201);
  });

  it('refuses sales that would open once the event has started', async () => {
    const startsAt = inHours(48);
    await expect(publishedEvent(organizer.api, undefined, { startsAt, salesOpenAt: startsAt })).rejects.toThrow('event.sales_open_after_start');
  });

  it('gives seats only to a buyer the gate let in', async () => {
    const show = await withRoom();
    const { id } = show.event;
    const refused = {
      nothing: undefined,
      nonsense: 'nonsense',
      'a pass': await sign(id, { purpose: 'pass' }),
      'one for another event': await sign('another-event'),
      "someone else's": await sign(id, { buyerId: 'someone-else' }),
      'one that is over': await sign(id, { until: t.clock.now().getTime() }),
      'one signed by someone else': await signNote(await noteKey('another-secret-of-32-characters-or-more'), { purpose: 'admission', eventId: id, buyerId, number: null, until: t.clock.now().getTime() + 60_000 }),
    };
    await valkey.zadd(roomKeys(id).inside, Date.now() + 60_000, buyerId);
    for (const [what, admission] of Object.entries(refused)) {
      const answer = await hold(show, admission);
      expect([what, answer.statusCode, answer.json<{ code: string }>().code]).toEqual([what, 409, 'hold.not_admitted']);
    }

    expect(await valkey.zscore(roomKeys(id).inside, buyerId)).not.toBeNull();
    expect((await hold(show, await sign(id))).statusCode).toBe(201);
    await expect.poll(() => valkey.zscore(roomKeys(id).inside, buyerId)).toBeNull();
    expect((await organizer.api('POST', `/v1/events/${id}/holds`, floor(show))).statusCode).toBe(201);
  });

  it('proves to the gate who a signed-in buyer is', async () => {
    const show = await withRoom();
    const answer = await passFor(show);
    expect(answer.statusCode).toBe(201);
    expect(await readNote(key, 'pass', answer.json<RoomPass>().pass, t.clock.now())).toMatchObject({ eventId: show.event.id, buyerId });
    expect(await valkey.hget(ROOMS_KEY, show.event.id)).toBe(organizer.orgId);
    expect((await t.http.inject({ method: 'POST', url: `/v1/store/${organizer.slug}/events/${show.event.id}/room-pass` })).statusCode).toBe(401);
  });

  it('has one room for an event, however its id is written', async () => {
    const show = await withRoom();
    const { id } = show.event;
    const capitals = { ...show, event: { ...show.event, id: id.toUpperCase() } };
    const { pass } = (await passFor(capitals)).json<RoomPass>();
    expect(await readNote(key, 'pass', pass, t.clock.now())).toMatchObject({ eventId: id });
    expect(await valkey.hmget(ROOMS_KEY, id, id.toUpperCase())).toEqual([organizer.orgId, null]);
    expect((await hold(capitals, await sign(id.toUpperCase()))).json()).toMatchObject({ statusCode: 409, code: 'hold.not_admitted' });
  });

  it('is good for one purchase, and for choosing again before it', async () => {
    const show = await withRoom({}, 0);
    const until = t.clock.now().getTime() + ADMISSION_MS;
    const admission = await sign(show.event.id, { until });
    const first = await hold(show, admission);
    await buyer.request('DELETE', `/v1/store/${organizer.slug}/holds/${first.json<{ id: string }>().id}`);
    const second = await hold(show, admission);
    expect(second.statusCode).toBe(201);
    expect((await buyer.request('POST', `/v1/store/${organizer.slug}/holds/${second.json<{ id: string }>().id}/claim`)).statusCode).toBeLessThan(300);
    expect((await hold(show, admission)).json()).toMatchObject({ statusCode: 409, code: 'hold.admission_used' });

    t.clock.advance(1);
    expect((await hold(show, await sign(show.event.id, { until: t.clock.now().getTime() + ADMISSION_MS }))).statusCode).toBe(201);
  });

  it('does not repeat a refusal once the buyer is let in, with the same idempotency key', async () => {
    const show = await withRoom();
    const again = { 'idempotency-key': 'one-try' };
    expect((await hold(show, undefined, again)).statusCode).toBe(409);
    expect((await hold(show, await sign(show.event.id), again)).statusCode).toBe(201);
  });

  it('has no pass for an event without a room, a draft, or an event of another store', async () => {
    expect((await passFor(await publishedEvent(organizer.api, undefined, { startsAt: inHours(48) }))).statusCode).toBe(404);
    const show = await withRoom();
    const { venue } = show;
    const draft = await organizer.api('POST', '/v1/events', { venueId: venue.id, name: 'Draft', startsAt: inHours(48), waitingRoom: true, ticketTypes: [{ name: 'All', priceMinor: 100, currency: 'INR', sectionIds: venue.sections.map((section) => section.id) }] });
    expect((await passFor({ venue, event: draft.json() })).statusCode).toBe(404);

    const rival = await createOrganizer(t, 'rooms-rival');
    await passFor(show); // now it is known, and comes from Valkey
    expect((await passFor(show, buyer, rival.slug)).statusCode).toBe(404);
  });

  it('asks Valkey and not Postgres about an event it knows, and keeps no pass for a repeated request', async () => {
    const show = await withRoom();
    await passFor(show);
    const event = await reported(show);
    await valkey.set(reporter(show), '1', 'PX', 60_000);
    await valkey.set(roomKeys(show.event.id).event, JSON.stringify({ ...event, status: 'closed' }), 'PX', 60_000);
    expect((await passFor(show)).json()).toMatchObject({ statusCode: 409, code: 'hold.event_not_on_sale' });
    await valkey.set(roomKeys(show.event.id).event, JSON.stringify(event), 'PX', 60_000);
    const ask = () => buyer.request('POST', `/v1/store/${organizer.slug}/events/${show.event.id}/room-pass`, { headers: { 'idempotency-key': 'a-pass' } });
    await ask();
    expect((await ask()).headers['idempotent-replayed']).toBeUndefined();
  });

  it('counts the places once for everyone who asks first', async () => {
    const show = await withRoom();
    const availability = vi.spyOn(t.app.get(InventoryService), 'availability');
    const answers = await Promise.all(Array.from({ length: 20 }, () => passFor(show)));
    expect(answers.every(({ statusCode }) => statusCode === 201)).toBe(true);
    expect(availability.mock.calls.filter(([, eventId]) => eventId === show.event.id).length).toBeLessThanOrEqual(2);
    availability.mockRestore();
  });

  it('tells the gate how many places are left, also when a buyer does not pay', async () => {
    const show = await withRoom({ holdTtlSeconds: 60 });
    await passFor(show);
    expect(await reported(show)).toMatchObject({ status: 'on_sale', opensAt: null, placesLeft: 310 });
    await hold(show, await sign(show.event.id));
    await expectReport(show, { placesLeft: 309 });
    t.clock.advance(61);
    await expectReport(show, { placesLeft: 310 });
  });

  it('tells the gate when sales close, and forgets the room when the event starts', async () => {
    const show = await withRoom({ startsAt: inHours(1) });
    await passFor(show);
    await organizer.api('POST', `/v1/events/${show.event.id}/close`);
    await expectReport(show, { status: 'closed', placesLeft: 0 });
    expect((await passFor(show)).json()).toMatchObject({ statusCode: 409, code: 'hold.event_not_on_sale' });
    await organizer.api('POST', `/v1/events/${show.event.id}/reopen`);
    await expectReport(show, { status: 'on_sale', placesLeft: 310 });
    t.clock.advance(HOUR);
    await expectReport(show, {});
    await expect.poll(() => valkey.hexists(ROOMS_KEY, show.event.id)).toBe(0);
    expect((await passFor(show)).json()).toMatchObject({ statusCode: 409, code: 'hold.event_started' });
  });

  it('reports again and again by itself while sales are open, and rarely before', async () => {
    const show = await withRoom();
    const later = await withRoom({ salesOpenAt: inHours(1) });
    await Promise.all([passFor(show), passFor(later)]);
    const { event } = roomKeys(show.event.id);
    const kept = await valkey.pttl(event);
    expect(kept).toBeGreaterThan(0);
    expect(kept).toBeLessThanOrEqual(10_000);
    expect(await valkey.pttl(roomKeys(later.event.id).event)).toBeGreaterThan(10_000);
    await valkey.del(event);
    await expect.poll(() => valkey.exists(event), { timeout: 20_000 }).toBe(1);
    expect(await valkey.pttl(reporter(show))).not.toBe(-1);
    await expect.poll(() => valkey.pttl(reporter(later)), { timeout: 20_000 }).toBeGreaterThan(10_000);
  });

  it('goes on with the other rooms when one cannot be reported', async () => {
    const missing = '00000000-0000-7000-8000-000000000000';
    // Alone in the list, the first one is asked for first
    await valkey.del(ROOMS_KEY);
    await valkey.hset(ROOMS_KEY, missing, organizer.orgId);
    const show = await withRoom();
    await passFor(show);
    await valkey.del(roomKeys(show.event.id).event);
    await expectReport(show, { status: 'on_sale' });
    expect(await valkey.hdel(ROOMS_KEY, missing)).toBe(1); // it was asked for all the time
  });

  it('tells the gate how long holds take, only those of buyers it let in', async () => {
    const show = await withRoom();
    const { holdSpeed } = roomKeys(show.event.id);
    await hold(show);
    await organizer.api('POST', `/v1/events/${show.event.id}/holds`, floor(show));
    await t.app.get(HoldSpeed).report();
    expect(await valkey.exists(holdSpeed)).toBe(0);

    await hold(show, await sign(show.event.id));
    await expect.poll(async () => Number((await valkey.hvals(holdSpeed))[0] ?? 0), { timeout: 20_000 }).toBeGreaterThan(0);
    // And it ends by itself
    await expect.poll(() => valkey.exists(holdSpeed), { timeout: 20_000 }).toBe(0);
  });
});
