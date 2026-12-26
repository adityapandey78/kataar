import type { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ADMISSION_HEADER,
  ADMISSION_MS,
  importTokenKey,
  verifyToken,
  type RoomEvent,
  roomKeys,
  type RoomPass,
  ROOMS_KEY,
  signToken,
} from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { HoldSpeed } from '@/modules/inventory/services/hold-speed.js';
import { InventoryService } from '@/modules/inventory/services/inventory.service.js';
import { RoomsService } from '@/modules/rooms/services/rooms.service.js';
import { type PublishedEvent, publishedEvent } from '@test/fixtures.js';
import {
  type Client,
  createOrganizer,
  createTestApp,
  type Organizer,
  ownerQuery,
  signInWithCode,
  type TestApp,
  testEnv,
  whileHoldIsHalfway,
} from '@test/support.js';

const HOUR = 3600;
const floor = ({ venue }: PublishedEvent) => ({
  generalAdmission: [{ sectionId: venue.sections[1]!.id, quantity: 1 }],
});
/** Whose turn it is to report the room, and until when. */
const reporter = ({ event }: PublishedEvent) => `room:{${event.id}}:reporter`;

describe('waiting room', () => {
  let t: TestApp;
  let organizer: Organizer;
  let buyer: Client;
  let buyerId: string;
  let valkey: Redis;
  let key: Awaited<ReturnType<typeof importTokenKey>>;

  beforeAll(async () => {
    // A database of its own: every API process reports every room it finds, each test file with its own clock
    t = await createTestApp([], { VALKEY_URL: `${testEnv().VALKEY_URL}/1` });
    organizer = await createOrganizer(t, 'rooms');
    valkey = t.app.get<Redis>(VALKEY);
    key = await importTokenKey(testEnv().GATE_SECRET);
  });
  afterAll(() => t.app.close());
  beforeEach(async () => {
    buyer = await signInWithCode(t);
    buyerId = (await buyer.request('GET', '/v1/auth/get-session')).json<{ user: { id: string } }>()
      .user.id;
  });

  const inHours = (hours: number) =>
    new Date(t.clock.now().getTime() + hours * HOUR * 1000).toISOString();
  const withRoom = (change: object = {}, price?: number) =>
    publishedEvent(
      organizer.api,
      undefined,
      { waitingRoom: true, startsAt: inHours(48), ...change },
      price,
    );
  const hold = (show: PublishedEvent, admission?: string, headers: object = {}) =>
    buyer.request('POST', `/v1/store/${organizer.slug}/events/${show.event.id}/holds`, {
      body: floor(show),
      headers: { ...headers, ...(admission && { [ADMISSION_HEADER]: admission }) },
    });
  const passFor = ({ event }: PublishedEvent, by = buyer, store = organizer.slug) =>
    by.request('POST', `/v1/store/${store}/events/${event.id}/room-pass`);
  const sign = (eventId: string, change: object = {}) =>
    signToken(key, {
      purpose: 'admission',
      eventId,
      buyerId,
      number: null,
      until: t.clock.now().getTime() + 60_000,
      ...change,
    });
  /** When a turn ends that begins now, by the clock of a gate that is ahead of ours. */
  const newTurn = () => t.clock.now().getTime() + 2000 + ADMISSION_MS;
  const reported = async ({ event }: PublishedEvent) =>
    JSON.parse((await valkey.get(roomKeys(event.id).event)) ?? 'null') as RoomEvent | null;
  const figures = async (show: PublishedEvent, api = organizer.api) => {
    const answer = await api('GET', `/v1/events/${show.event.id}/room`);
    return { status: answer.statusCode, ...answer.json<object>() };
  };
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
    const show = await publishedEvent(organizer.api, undefined, {
      startsAt: inHours(48),
      salesOpenAt: inHours(1),
    });
    const early = await hold(show);
    expect([early.statusCode, early.json<{ code: string }>().code]).toEqual([
      409,
      'hold.sales_not_open',
    ]);
    expect(
      (await organizer.api('POST', `/v1/events/${show.event.id}/holds`, floor(show))).statusCode,
    ).toBe(201);
    t.clock.advance(HOUR);
    expect((await hold(show)).statusCode).toBe(201);
  });

  it('refuses sales that would open once the event has started', async () => {
    const startsAt = inHours(48);
    await expect(
      publishedEvent(organizer.api, undefined, { startsAt, salesOpenAt: startsAt }),
    ).rejects.toThrow('event.sales_open_after_start');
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
      'one signed by someone else': await signToken(
        await importTokenKey('another-secret-of-32-characters-or-more'),
        {
          purpose: 'admission',
          eventId: id,
          buyerId,
          number: null,
          until: t.clock.now().getTime() + 60_000,
        },
      ),
    };
    await valkey.zadd(roomKeys(id).inside, Date.now() + 60_000, buyerId);
    for (const [what, admission] of Object.entries(refused)) {
      const answer = await hold(show, admission);
      expect([what, answer.statusCode, answer.json<{ code: string }>().code]).toEqual([
        what,
        409,
        'hold.not_admitted',
      ]);
    }

    expect(await valkey.zscore(roomKeys(id).inside, buyerId)).not.toBeNull();
    expect((await hold(show, await sign(id))).statusCode).toBe(201);
    await expect.poll(() => valkey.zscore(roomKeys(id).inside, buyerId)).toBeNull();
    expect((await organizer.api('POST', `/v1/events/${id}/holds`, floor(show))).statusCode).toBe(
      201,
    );
  });

  it('does not know a turn from before the opening, as after one that was put off too late', async () => {
    const salesOpenAt = inHours(1);
    const show = await withRoom({ salesOpenAt });
    const turnAt = (began: number) => sign(show.event.id, { until: began + ADMISSION_MS });
    t.clock.advance(HOUR);
    expect((await hold(show, await turnAt(Date.parse(salesOpenAt) - 1))).json()).toMatchObject({
      statusCode: 409,
      code: 'hold.not_admitted',
    });
    expect((await hold(show, await turnAt(Date.parse(salesOpenAt)))).statusCode).toBe(201);
  });

  it('proves to the gate who a signed-in buyer is', async () => {
    const show = await withRoom();
    const answer = await passFor(show);
    expect(answer.statusCode).toBe(201);
    expect(
      await verifyToken(key, 'pass', answer.json<RoomPass>().pass, t.clock.now()),
    ).toMatchObject({
      eventId: show.event.id,
      buyerId,
    });
    expect(await valkey.hget(ROOMS_KEY, show.event.id)).toBe(organizer.orgId);
    expect(
      (
        await t.http.inject({
          method: 'POST',
          url: `/v1/store/${organizer.slug}/events/${show.event.id}/room-pass`,
        })
      ).statusCode,
    ).toBe(401);
  });

  it('has one room for an event, however its id is written', async () => {
    const show = await withRoom();
    const { id } = show.event;
    const capitals = { ...show, event: { ...show.event, id: id.toUpperCase() } };
    const { pass } = (await passFor(capitals)).json<RoomPass>();
    expect(await verifyToken(key, 'pass', pass, t.clock.now())).toMatchObject({ eventId: id });
    expect(await valkey.hmget(ROOMS_KEY, id, id.toUpperCase())).toEqual([organizer.orgId, null]);
    expect((await hold(capitals, await sign(id.toUpperCase()))).json()).toMatchObject({
      statusCode: 409,
      code: 'hold.not_admitted',
    });
  });

  it('is good for one purchase, and for choosing again before it', async () => {
    const show = await withRoom({}, 0);
    const until = newTurn();
    const admission = await sign(show.event.id, { until });
    const first = await hold(show, admission);
    await buyer.request(
      'DELETE',
      `/v1/store/${organizer.slug}/holds/${first.json<{ id: string }>().id}`,
    );
    const second = await hold(show, admission);
    expect(second.statusCode).toBe(201);
    expect(
      (
        await buyer.request(
          'POST',
          `/v1/store/${organizer.slug}/holds/${second.json<{ id: string }>().id}/claim`,
        )
      ).statusCode,
    ).toBeLessThan(300);
    expect((await hold(show, admission)).json()).toMatchObject({
      statusCode: 409,
      code: 'hold.admission_used',
    });

    expect((await hold(show, await sign(show.event.id, { until: until + 1 }))).statusCode).toBe(
      201,
    );
  });

  it('is good for one purchase also when a second request is halfway through while the first one buys', async () => {
    const show = await withRoom({}, 0);
    const admission = await sign(show.event.id, { until: newTurn() });
    const place = (body: object) =>
      buyer.request('POST', `/v1/store/${organizer.slug}/events/${show.event.id}/holds`, {
        body,
        headers: { [ADMISSION_HEADER]: admission },
      });
    const [seat] = (
      await organizer.api(
        'GET',
        `/v1/events/${show.event.id}/seats?sectionId=${show.venue.sections[0]!.id}`,
      )
    ).json<{ seats: { seatId: string }[] }>().seats;
    await ownerQuery('update ticket_types set price_minor = 0 where event_id = $1', [
      show.event.id,
    ]);
    const second = await whileHoldIsHalfway(
      t,
      () => place(floor(show)),
      async () => {
        const { id } = (await place({ seatIds: [seat!.seatId] })).json<{ id: string }>();
        expect(
          (await buyer.request('POST', `/v1/store/${organizer.slug}/holds/${id}/claim`)).statusCode,
        ).toBeLessThan(300);
      },
    );
    expect(second.json()).toMatchObject({ statusCode: 409, code: 'hold.admission_used' });
  });

  it('ends the turn of a buyer who has bought, but not the place they took after it', async () => {
    const show = await withRoom({}, 0);
    const { places, admitted } = roomKeys(show.event.id);
    const buy = async (until: number, meanwhile = async (): Promise<unknown> => undefined) => {
      const { id } = (await hold(show, await sign(show.event.id, { until }))).json<{
        id: string;
      }>();
      await meanwhile();
      expect(
        (await buyer.request('POST', `/v1/store/${organizer.slug}/holds/${id}/claim`)).statusCode,
      ).toBeLessThan(300);
    };
    await valkey.hset(places, { [buyerId]: 1, other: 2 });
    const turn = newTurn();
    await valkey.hset(admitted, { [buyerId]: turn, other: 2 });
    await buy(turn);
    await expect.poll(() => valkey.hgetall(places)).toEqual({ other: '2' });
    expect(await valkey.hgetall(admitted)).toEqual({ other: '2' });

    // Paid for so late that the buyer already stands in the queue again
    await valkey.hset(places, { [buyerId]: 3 });
    const script = vi.spyOn(valkey, 'eval');
    await buy(turn + 1);
    await expect.poll(() => script.mock.results.length).toBeGreaterThan(0);
    await Promise.all(script.mock.results.map(({ value }) => value as Promise<unknown>));
    expect(await valkey.hget(places, buyerId)).toBe('3');

    // Or has been let in again by then
    script.mockClear();
    await buy(turn + 2, () => valkey.hset(admitted, { [buyerId]: turn + 60_000 }));
    await expect.poll(() => script.mock.results.length).toBeGreaterThan(0);
    await Promise.all(script.mock.results.map(({ value }) => value as Promise<unknown>));
    script.mockRestore();
    expect([await valkey.hget(places, buyerId), await valkey.hexists(admitted, buyerId)]).toEqual([
      '3',
      1,
    ]);
  });

  it('does not repeat a refusal once the buyer is let in, with the same idempotency key', async () => {
    const show = await withRoom();
    const again = { 'idempotency-key': 'one-try' };
    expect((await hold(show, undefined, again)).statusCode).toBe(409);
    expect((await hold(show, await sign(show.event.id), again)).statusCode).toBe(201);
  });

  it('has no pass for an event without a room, a draft, or an event of another store', async () => {
    expect(
      (await passFor(await publishedEvent(organizer.api, undefined, { startsAt: inHours(48) })))
        .statusCode,
    ).toBe(404);
    const show = await withRoom();
    const { venue } = show;
    const draft = await organizer.api('POST', '/v1/events', {
      venueId: venue.id,
      name: 'Draft',
      startsAt: inHours(48),
      waitingRoom: true,
      ticketTypes: [
        {
          name: 'All',
          priceMinor: 100,
          currency: 'INR',
          sectionIds: venue.sections.map((section) => section.id),
        },
      ],
    });
    expect((await passFor({ venue, event: draft.json() })).statusCode).toBe(404);

    const rival = await createOrganizer(t, 'rooms-rival');
    await passFor(show); // now it is known, and comes from Valkey
    expect((await passFor(show, buyer, rival.slug)).statusCode).toBe(404);
    // And asking there does not stop the queue here
    expect(await valkey.exists(roomKeys(show.event.id).event)).toBe(1);
  });

  it('asks Valkey and not Postgres about an event it knows, and keeps no pass for a repeated request', async () => {
    const show = await withRoom();
    await passFor(show);
    const event = await reported(show);
    await valkey.set(reporter(show), '1', 'PX', 60_000);
    await valkey.set(
      roomKeys(show.event.id).event,
      JSON.stringify({ ...event, status: 'closed' }),
      'PX',
      60_000,
    );
    expect((await passFor(show)).json()).toMatchObject({
      statusCode: 409,
      code: 'hold.event_not_on_sale',
    });
    await valkey.set(roomKeys(show.event.id).event, JSON.stringify(event), 'PX', 60_000);
    const ask = () =>
      buyer.request('POST', `/v1/store/${organizer.slug}/events/${show.event.id}/room-pass`, {
        headers: { 'idempotency-key': 'a-pass' },
      });
    await ask();
    expect((await ask()).headers['idempotent-replayed']).toBeUndefined();
  });

  it('lets nobody queue who already has as many tickets as one person may have', async () => {
    const show = await withRoom({ maxTicketsPerHold: 1, maxTicketsPerPerson: 2 }, 0);
    await valkey.set(reporter(show), '1', 'PX', 60_000);
    const buy = async (until: number) => {
      const { id } = (await hold(show, await sign(show.event.id, { until }))).json<{
        id: string;
      }>();
      expect(
        (await buyer.request('POST', `/v1/store/${organizer.slug}/holds/${id}/claim`)).statusCode,
      ).toBeLessThan(300);
    };
    await buy(newTurn());
    expect((await passFor(show)).statusCode).toBe(201);
    await buy(newTurn() + 1);
    expect((await passFor(show)).json()).toMatchObject({
      statusCode: 409,
      code: 'hold.person_limit',
      message: 'You have 2 tickets for this event, the most for one person.',
      details: { max: 2, left: 0 },
    });
    expect((await passFor(show, await signInWithCode(t))).statusCode).toBe(201);

    // As an API from before there was a limit reports it
    const { maxTicketsPerPerson: _, ...older } = (await reported(show))!;
    await valkey.set(roomKeys(show.event.id).event, JSON.stringify(older), 'PX', 60_000);
    expect((await passFor(show)).statusCode).toBe(201);
  });

  it('asks Postgres what a buyer has only where there is a limit and only once sales are open, so not for the crowd before it', async () => {
    // Its own organization, so that nobody else's rooms are counted
    const own = await createOrganizer(t, 'rooms-crowd');
    const roomOf = async (limit: object) => {
      const show = await publishedEvent(own.api, undefined, {
        startsAt: inHours(48),
        salesOpenAt: inHours(1),
        waitingRoom: true,
        ...limit,
      });
      await valkey.set(reporter(show), '1', 'PX', 60_000); // reports ask Postgres too
      await passFor(show, buyer, own.slug);
      return show;
    };
    const [limited, open] = [await roomOf({ maxTicketsPerPerson: 10 }), await roomOf({})];
    const transactions = vi.spyOn(t.app.get(TenantDb), 'withTenant');
    const askedFor = async (show: PublishedEvent) => {
      transactions.mockClear();
      expect((await passFor(show, buyer, own.slug)).statusCode).toBe(201);
      return transactions.mock.calls.filter(([orgId]) => orgId === own.orgId).length;
    };
    expect([await askedFor(limited), await askedFor(open)]).toEqual([0, 0]);
    t.clock.advance(HOUR);
    expect([await askedFor(limited), await askedFor(open)]).toEqual([1, 0]);
    transactions.mockRestore();
  });

  it('counts the places once for everyone who asks first', async () => {
    const show = await withRoom();
    const availability = vi.spyOn(t.app.get(InventoryService), 'loadAvailability');
    const answers = await Promise.all(Array.from({ length: 20 }, () => passFor(show)));
    expect(answers.every(({ statusCode }) => statusCode === 201)).toBe(true);
    expect(
      availability.mock.calls.filter(([, eventId]) => eventId === show.event.id).length,
    ).toBeLessThanOrEqual(2);
    availability.mockRestore();
  });

  it('tells the gate how many places are left, also when a buyer does not pay', async () => {
    const show = await withRoom({ holdTtlSeconds: 60 });
    await passFor(show);
    expect(await reported(show)).toMatchObject({
      status: 'on_sale',
      opensAt: null,
      placesLeft: 310,
    });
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
    expect((await passFor(show)).json()).toMatchObject({
      statusCode: 409,
      code: 'hold.event_not_on_sale',
    });
    await organizer.api('POST', `/v1/events/${show.event.id}/reopen`);
    await expectReport(show, { status: 'on_sale', placesLeft: 310 });
    t.clock.advance(HOUR);
    await expectReport(show, {});
    await expect.poll(() => valkey.hexists(ROOMS_KEY, show.event.id)).toBe(0);
    expect((await passFor(show)).json()).toMatchObject({
      statusCode: 409,
      code: 'hold.event_started',
    });
  });

  it('keeps the room of an event that sells on after its start, until its sales end', async () => {
    const salesEndAt = inHours(3);
    const show = await withRoom({ startsAt: inHours(1), endsAt: salesEndAt, salesEndAt });
    await passFor(show);
    t.clock.advance(2 * HOUR);
    await expectReport(show, { salesEndAt: Date.parse(salesEndAt), placesLeft: 310 });
    expect((await passFor(show)).statusCode).toBe(201);
    t.clock.advance(HOUR);
    await expectReport(show, { placesLeft: 0 });
    await expect.poll(() => valkey.hexists(ROOMS_KEY, show.event.id)).toBe(0);
    expect((await passFor(show)).json()).toMatchObject({
      statusCode: 409,
      code: 'hold.sales_ended',
    });
  });

  it('keeps the room of an event that was moved, past its old start, and tells the gate the new one at once', async () => {
    const show = await withRoom({ startsAt: inHours(1) });
    await passFor(show);
    await valkey.set(reporter(show), '1', 'PX', 60_000); // the next report was a minute away
    const startsAt = inHours(5);
    expect(
      (
        await organizer.owner.request('PUT', `/v1/events/${show.event.id}/date`, {
          body: { startsAt },
        })
      ).statusCode,
    ).toBe(200);
    expect(await reported(show)).toMatchObject({
      status: 'on_sale',
      startsAt: Date.parse(startsAt),
    });
    t.clock.advance(2 * HOUR);
    await expectReport(show, { status: 'on_sale', placesLeft: 310 });
    expect((await passFor(show)).statusCode).toBe(201);
    expect((await hold(show, await sign(show.event.id))).statusCode).toBe(201);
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
    await expect
      .poll(() => valkey.pttl(reporter(later)), { timeout: 20_000 })
      .toBeGreaterThan(10_000);
  });

  it('tells the gate at once when the organizer moves the opening, closes sales or opens them again', async () => {
    const show = await withRoom({ salesOpenAt: inHours(2) });
    const { id } = show.event;
    await passFor(show);
    const later = inHours(5);
    await organizer.api('PUT', `/v1/events/${id}/opening`, {
      salesOpenAt: later,
      waitingRoom: true,
    });
    expect(await reported(show)).toMatchObject({ opensAt: Date.parse(later) });
    await organizer.api('POST', `/v1/events/${id}/close`);
    expect(await reported(show)).toMatchObject({ status: 'closed' });
    await organizer.api('POST', `/v1/events/${id}/reopen`);
    expect(await reported(show)).toMatchObject({ status: 'on_sale' });
    await valkey.set(reporter(show), '1', 'PX', 60_000); // the next report was a minute away
    await organizer.api('PUT', `/v1/events/${id}/opening`, {
      salesOpenAt: null,
      waitingRoom: true,
    });
    expect((await reported(show))!.opensAt).toBeLessThanOrEqual(t.clock.now().getTime());
    expect(await valkey.pttl(reporter(show))).toBeLessThanOrEqual(2_000);
  });

  it('tells the gate at once that an event is cancelled, so that nobody goes on waiting for it', async () => {
    const show = await withRoom();
    await passFor(show);
    expect(await reported(show)).toMatchObject({ status: 'on_sale' });
    await valkey.set(reporter(show), '1', 'PX', 60_000); // the next report was a minute away
    expect(
      (await organizer.owner.request('POST', `/v1/events/${show.event.id}/cancel`)).statusCode,
    ).toBe(202);
    expect(await reported(show)).toMatchObject({ status: 'closed' });
  });

  it('tells the gate of the next opening while nothing is on sale between two batches, and asks there too who may have more', async () => {
    const { venue } = await publishedEvent(organizer.api);
    const batches = [
      { name: 'First', priceMinor: 100, endsAt: inHours(2) },
      { name: 'Second', priceMinor: 200, opensAt: inHours(5) },
    ];
    const ticketTypes = [
      {
        name: 'All',
        priceMinor: 200,
        currency: 'INR',
        sectionIds: venue.sections.map(({ id }) => id),
        batches,
      },
    ];
    const [salesOpenAt, opensAt] = [inHours(1), batches[1]!.opensAt!];
    const event = (
      await organizer.api('POST', '/v1/events', {
        venueId: venue.id,
        name: 'Two openings',
        startsAt: inHours(48),
        salesOpenAt,
        waitingRoom: true,
        maxTicketsPerHold: 1,
        maxTicketsPerPerson: 1,
        ticketTypes,
      })
    ).json<PublishedEvent['event']>();
    await organizer.api('POST', `/v1/events/${event.id}/publish`);
    const show = { venue, event };
    await passFor(show);
    await expectReport(show, { opensAt: Date.parse(salesOpenAt), opensAgain: false });
    t.clock.advance(1.5 * HOUR);
    await expectReport(show, { opensAt: Date.parse(salesOpenAt), opensAgain: false });
    const held = (await hold(show, await sign(show.event.id))).json<{ id: string }>();
    await organizer.api('POST', `/v1/holds/${held.id}/confirm`);
    t.clock.advance(HOUR);
    await expectReport(show, { opensAt: Date.parse(opensAt), opensAgain: true });
    expect((await passFor(show)).json()).toMatchObject({
      statusCode: 409,
      code: 'hold.person_limit',
    });
    t.clock.advance(3 * HOUR);
    await expectReport(show, { opensAt: Date.parse(opensAt), opensAgain: true });
  });

  it('lets those who wait keep their place while held tickets of a batch can come back, and begins anew when all of them are paid', async () => {
    const { venue } = await publishedEvent(organizer.api);
    const batches = [
      { name: 'First', priceMinor: 100, quantity: 3 },
      { name: 'Second', priceMinor: 200, opensAt: inHours(5) },
    ];
    const ticketTypes = [
      {
        name: 'All',
        priceMinor: 200,
        currency: 'INR',
        sectionIds: venue.sections.map(({ id }) => id),
        batches,
      },
    ];
    const event = (
      await organizer.api('POST', '/v1/events', {
        venueId: venue.id,
        name: 'Three first',
        startsAt: inHours(48),
        waitingRoom: true,
        ticketTypes,
      })
    ).json<PublishedEvent['event']>();
    await organizer.api('POST', `/v1/events/${event.id}/publish`);
    const show = { venue, event };
    await passFor(show);
    await expectReport(show, { opensAt: null, placesLeft: 3 });
    const { id } = (
      await organizer.api('POST', `/v1/events/${event.id}/holds`, {
        generalAdmission: [{ sectionId: venue.sections[1]!.id, quantity: 3 }],
      })
    ).json<{ id: string }>();
    await expectReport(show, { opensAt: null, opensAgain: false, placesLeft: 0 });
    expect((await organizer.api('POST', `/v1/holds/${id}/confirm`)).statusCode).toBe(200);
    await expectReport(show, {
      opensAt: Date.parse(batches[1]!.opensAt!),
      opensAgain: true,
      placesLeft: 307,
    });
  });

  it('begins anew one hold time before the next batch opens, also while somebody holds the last tickets, and the API lets in the same people', async () => {
    const { venue } = await publishedEvent(organizer.api);
    const opensAt = inHours(1);
    const batches = [
      { name: 'First', priceMinor: 100, quantity: 3 },
      { name: 'Second', priceMinor: 200, opensAt },
    ];
    const ticketTypes = [
      {
        name: 'All',
        priceMinor: 200,
        currency: 'INR',
        sectionIds: venue.sections.map(({ id }) => id),
        batches,
      },
    ];
    const event = (
      await organizer.api('POST', '/v1/events', {
        venueId: venue.id,
        name: 'Held until the next',
        startsAt: inHours(48),
        waitingRoom: true,
        holdTtlSeconds: 480,
        ticketTypes,
      })
    ).json<PublishedEvent['event']>();
    await organizer.api('POST', `/v1/events/${event.id}/publish`);
    const show = { venue, event };
    await passFor(show);
    const minutesBefore = (minutes: number) =>
      t.clock.advance((Date.parse(opensAt) - t.clock.now().getTime()) / 1000 - minutes * 60);
    minutesBefore(9);
    const hold = () =>
      organizer.api('POST', `/v1/events/${event.id}/holds`, {
        generalAdmission: [{ sectionId: venue.sections[1]!.id, quantity: 3 }],
      });
    const early = (await hold()).json<{ id: string }>();
    await expectReport(show, { opensAt: null, opensAgain: false, placesLeft: 0 });
    await organizer.api('DELETE', `/v1/holds/${early.id}`);
    // Nobody pays for these three, and they are held until after the next batch has opened
    minutesBefore(5);
    await hold();
    await expectReport(show, { opensAt: Date.parse(opensAt), opensAgain: true });

    const holdFor = async (began: number) =>
      (
        await buyer.request('POST', `/v1/store/${organizer.slug}/events/${event.id}/holds`, {
          body: floor(show),
          headers: { [ADMISSION_HEADER]: await sign(event.id, { until: began + ADMISSION_MS }) },
        })
      ).json<{ code?: string }>().code;
    minutesBefore(0);
    await expectReport(show, { opensAt: Date.parse(opensAt), opensAgain: true });
    expect(await holdFor(Date.parse(opensAt) - 60_000)).toBe('hold.not_admitted');
    expect(await holdFor(Date.parse(opensAt))).toBeUndefined();
  });

  it('changes the event even when the gate cannot be told, and tells it a moment later', async () => {
    const show = await withRoom({ salesOpenAt: inHours(2) });
    await passFor(show);
    await valkey.set(reporter(show), '1', 'PX', 60_000);
    const later = inHours(3);
    const availability = vi
      .spyOn(t.app.get(InventoryService), 'loadAvailability')
      .mockRejectedValue(new Error('down'));
    const answer = await organizer.api('PUT', `/v1/events/${show.event.id}/opening`, {
      salesOpenAt: later,
      waitingRoom: true,
    });
    availability.mockRestore();
    expect(answer.statusCode).toBe(200);
    await expect
      .poll(async () => (await reported(show))?.opensAt, { timeout: 20_000 })
      .toBe(Date.parse(later));
  });

  it('does not leave the gate with the old opening when a slower report comes in after the change', async () => {
    const show = await withRoom({ salesOpenAt: inHours(2) });
    const later = inHours(3);
    await valkey.set(reporter(show), '1', 'PX', 60_000);
    const inventory = t.app.get(InventoryService);
    const count = inventory.loadAvailability.bind(inventory);
    const { promise: held, resolve: goOn } = Promise.withResolvers<void>();
    const { promise: counting, resolve: isCounting } = Promise.withResolvers<void>();
    const availability = vi
      .spyOn(inventory, 'loadAvailability')
      .mockImplementationOnce(async (...of) => {
        isCounting();
        await held;
        return count(...of);
      });
    const slow = passFor(show);
    await counting;
    await valkey.hset(ROOMS_KEY, show.event.id, organizer.orgId);
    await organizer.api('PUT', `/v1/events/${show.event.id}/opening`, {
      salesOpenAt: later,
      waitingRoom: true,
    });
    goOn();
    await slow;
    availability.mockRestore();
    await expect
      .poll(async () => (await reported(show))?.opensAt, { timeout: 20_000 })
      .toBe(Date.parse(later));
  });

  it('has no room any more once the organizer switches it off, and the same one when it is on again', async () => {
    const show = await withRoom({ salesOpenAt: inHours(2) });
    const { id } = show.event;
    const setRoom = (waitingRoom: boolean) =>
      organizer.api('PUT', `/v1/events/${id}/opening`, { salesOpenAt: inHours(2), waitingRoom });
    await passFor(show);
    await setRoom(false);
    expect([
      await reported(show),
      await valkey.hexists(ROOMS_KEY, id),
      (await passFor(show)).statusCode,
    ]).toEqual([null, 0, 404]);
    await setRoom(true);
    expect((await passFor(show)).statusCode).toBe(201);
    expect(await valkey.hget(ROOMS_KEY, id)).toBe(organizer.orgId);
  });

  describe('as the organizer sees it', () => {
    it('counts who joined, who waits, who was let in and who is choosing now', async () => {
      const show = await withRoom();
      expect(await figures(show)).toEqual({
        status: 200,
        joined: 0,
        waiting: 0,
        letIn: 0,
        choosing: 0,
      });
      const { last, queue, inside } = roomKeys(show.event.id);
      const now = t.clock.now().getTime();
      await valkey.set(last, 50);
      expect(await figures(show)).toMatchObject({ joined: 50, waiting: 50 });
      await valkey.hset(queue, { size: 40, called: 30, arrived: 25 });
      await valkey.zadd(
        inside,
        now - 1,
        'gone',
        now + 1000,
        'choosing',
        now + 2000,
        'choosing too',
      );
      expect(await figures(show)).toEqual({
        status: 200,
        joined: 50,
        waiting: 20,
        letIn: 25,
        choosing: 2,
      });
      // Who came late to a sold-out room was not called, and still there are more calls than people
      await valkey.hset(queue, { called: 60 });
      expect(await figures(show)).toMatchObject({ waiting: 0 });
    });

    it('stands in the list of events and on the page of each one, with the opening', async () => {
      const salesOpenAt = inHours(2);
      const { id } = (await withRoom({ salesOpenAt })).event;
      const { shows } = (await organizer.api('GET', '/v1/events?limit=100')).json<{
        shows: { id: string }[];
      }>();
      const { show } = (await organizer.api('GET', `/v1/events/${id}/sales`)).json<{
        show: object;
      }>();
      for (const row of [shows.find((one) => one.id === id), show]) {
        expect(row).toMatchObject({ salesOpenAt, waitingRoom: true });
      }
    });

    it('is only for the organization itself, and only for events with a waiting room', async () => {
      const show = await withRoom();
      const rival = await createOrganizer(t, 'rival');
      expect((await figures(show, rival.api)).status).toBe(404);
      expect((await figures(await publishedEvent(organizer.api))).status).toBe(404);
      expect((await buyer.request('GET', `/v1/events/${show.event.id}/room`)).statusCode).toBe(403);
    });
  });

  it('goes on with the other rooms when one cannot be reported', async () => {
    const [broken, show] = [await withRoom(), await withRoom()];
    // Whichever is asked for first, it is asked for beside the one that fails
    for (const one of [broken, show]) {
      await passFor(one);
    }
    const inventory = t.app.get(InventoryService);
    const works = inventory.loadAvailability.bind(inventory);
    const availability = vi
      .spyOn(inventory, 'loadAvailability')
      .mockImplementation((orgId, eventId) =>
        eventId === broken.event.id ? Promise.reject(new Error('down')) : works(orgId, eventId),
      );
    await valkey.del(roomKeys(show.event.id).event, reporter(broken));
    await expectReport(show, { status: 'on_sale' });
    expect(availability.mock.calls.some(([, eventId]) => eventId === broken.event.id)).toBe(true);
    expect(await valkey.hexists(ROOMS_KEY, broken.event.id)).toBe(1); // asked for again next time
    availability.mockRestore();
  });

  it('tells the gate how long holds take, only those of buyers it let in', async () => {
    const show = await withRoom();
    const { holdSpeed } = roomKeys(show.event.id);
    await hold(show);
    await organizer.api('POST', `/v1/events/${show.event.id}/holds`, floor(show));
    await t.app.get(HoldSpeed).report();
    expect(await valkey.exists(holdSpeed)).toBe(0);

    await hold(show, await sign(show.event.id));
    await expect
      .poll(async () => Number((await valkey.hvals(holdSpeed))[0] ?? 0), { timeout: 20_000 })
      .toBeGreaterThan(0);
    // And it ends by itself
    await expect.poll(() => valkey.exists(holdSpeed), { timeout: 20_000 }).toBe(0);
  });
});
