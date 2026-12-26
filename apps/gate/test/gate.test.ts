import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { Redis } from 'ioredis';
import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  commitmentTo,
  type Json,
  importTokenKey,
  type TokenPurpose,
  positionOf,
  verifyToken,
  type RoomAdmission,
  type RoomEvent,
  type RoomPlace,
  ROOMS_KEY,
  type RoomView,
  signToken,
} from '@kataar/shared';
import { buildApp } from '../src/app.ts';
import { gateKeys } from '../src/keys.ts';
import { Rooms } from '../src/rooms.ts';
import { DRAW } from '../src/scripts.ts';

const key = await importTokenKey('test-secret-of-at-least-32-characters');
const WEB_URL = 'http://localhost:3100';
const MINUTE = 60_000;

let container: StartedTestContainer;
let valkey: Redis;
let clock = Date.now();
let eventId: string;
let gate: FastifyInstance;
let rooms: Rooms;

const startGate = async (connection = valkey) => {
  const made = new Rooms({
    valkey: connection,
    now: () => clock,
    onError: (error) => {
      throw error;
    },
  });
  return {
    rooms: made,
    app: await buildApp({
      rooms: made,
      key,
      webUrl: WEB_URL,
      now: () => clock,
      isReady: async () => true,
    }),
  };
};

/** What the API would write. */
const report = (change: Partial<RoomEvent> = {}) =>
  valkey.set(
    gateKeys(eventId).event,
    JSON.stringify({
      status: 'on_sale',
      opensAt: clock + MINUTE,
      startsAt: clock + 60 * MINUTE,
      placesLeft: 500,
      maxTicketsPerPerson: null,
      ...change,
    } satisfies RoomEvent),
  );

const sign = (
  purpose: TokenPurpose,
  buyerId: string,
  change: { eventId?: string; number?: number; until?: number } = {},
) =>
  signToken(key, {
    purpose,
    eventId,
    buyerId,
    number: null,
    until: clock + 10 * MINUTE,
    ...change,
  });
const post = (path: string, body: object, app = gate) =>
  app.inject({ method: 'POST', url: `/rooms/${eventId}/${path}`, payload: body });
const join = async (buyerId: string) =>
  (await post('places', { pass: await sign('pass', buyerId) })).json<RoomPlace>();
/** All at once. Says how many of them were answered. */
const joinTimes = async (times: number, buyerId: string) => {
  const pass = await sign('pass', buyerId);
  const answers = await Promise.all(Array.from({ length: times }, () => post('places', { pass })));
  return answers.filter(({ statusCode }) => statusCode < 300).length;
};
const enter = (place: string) => post('admissions', { place });
const view = async () => (await gate.inject(`/rooms/${eventId}`)).json<Json<RoomView>>();
/** What each API process would write about how long holds of this event take. */
const holdsTake = (speeds: Record<string, number>) =>
  valkey.hset(gateKeys(eventId).holdSpeed, speeds);
const called = async () => Number(await valkey.hget(gateKeys(eventId).queue, 'called'));
/** A second later: whichever process called last does not keep the next one from it. */
const nextSecond = async (by = rooms) => {
  clock += 1000;
  await valkey.del(gateKeys(eventId).caller);
  await by.tick();
};
const open = async () => {
  clock += MINUTE;
  await nextSecond();
};

/** A crowd asks all the time, and must not get past the cache just when the gate is in trouble. */
const expectCachedRefusal = async (app: FastifyInstance) => {
  const answer = await app.inject(`/rooms/${eventId}`);
  expect(answer.json()).toMatchObject({ statusCode: 503, code: 'room.unavailable' });
  expect(answer.headers['cache-control']).toBe('public, max-age=1');
};

beforeAll(async () => {
  container = await new GenericContainer('valkey/valkey:9.2-alpine')
    .withExposedPorts(6379)
    .withWaitStrategy(Wait.forLogMessage(/Ready to accept connections/))
    .start();
  valkey = new Redis(container.getMappedPort(6379), container.getHost());
});
afterAll(async () => {
  await valkey.quit();
  await container.stop();
});
beforeEach(async () => {
  await valkey.flushall();
  clock = Date.now();
  eventId = randomUUID();
  ({ rooms, app: gate } = await startGate());
  await valkey.hset(ROOMS_KEY, eventId, 'org');
  await report();
  await rooms.tick();
});

describe('joining', () => {
  it('gives a buyer one number, however often and at once they ask, and at however many gates', async () => {
    const pass = await sign('pass', 'asha');
    const gates = await Promise.all(Array.from({ length: 5 }, () => startGate()));
    const answers = await Promise.all(
      gates.flatMap(({ app }) => Array.from({ length: 10 }, () => post('places', { pass }, app))),
    );
    expect(answers.map((answer) => answer.statusCode).toSorted()).toEqual([
      ...Array.from({ length: 49 }, () => 200),
      201,
    ]);
    expect(new Set(answers.map((answer) => answer.json<RoomPlace>().number))).toEqual(new Set([1]));
    expect((await join('meera')).number).toBe(2);
  });

  it('needs a pass for this event that is not over', async () => {
    const refused = [
      await sign('place', 'asha'),
      await sign('pass', 'asha', { eventId: randomUUID() }),
      await sign('pass', 'asha', { until: clock }),
      'nonsense',
    ];
    for (const pass of refused) {
      expect((await post('places', { pass })).statusCode).toBe(401);
    }
    expect((await post('places', {})).statusCode).toBe(400);
    expect(await valkey.exists(gateKeys(eventId).last)).toBe(0);
  });

  it('is one room, however the event id is written', async () => {
    const answer = await gate.inject({
      method: 'POST',
      url: `/rooms/${eventId.toUpperCase()}/places`,
      payload: { pass: await sign('pass', 'asha') },
    });
    expect(answer.statusCode).toBe(201);
    expect((await join('asha')).number).toBe(1);
  });

  it('is over when sales are closed, or when the event starts and nobody said until when it sells', async () => {
    await report({ status: 'closed' });
    await rooms.tick();
    expect((await post('places', { pass: await sign('pass', 'asha') })).json()).toMatchObject({
      statusCode: 409,
      code: 'room.closed',
    });
    expect((await enter(await sign('place', 'asha', { number: 1 }))).json()).toMatchObject({
      statusCode: 409,
      code: 'room.closed',
    });
    await report({ startsAt: clock });
    await rooms.tick();
    expect((await view()).state).toBe('closed');
  });

  it('goes on while an event that has started sells on, until its sales end', async () => {
    const salesEndAt = clock + 2 * MINUTE;
    await report({ opensAt: null, startsAt: clock - MINUTE, salesEndAt });
    const { place } = await join('asha');
    await nextSecond(); // draws
    await nextSecond(); // calls
    expect((await view()).state).toBe('open');
    expect((await enter(place)).statusCode).toBe(200);
    clock = salesEndAt;
    expect((await view()).state).toBe('closed');
  });
});

describe('the opening', () => {
  it('draws the order of everyone who is there, and shows that it was not chosen afterwards', async () => {
    const early = await Promise.all(['a', 'b', 'c', 'd', 'e'].map(join));
    const before = await view();
    expect(before).toMatchObject({ state: 'waiting', called: 0, draw: null });
    expect((await enter(early[0]!.place)).json()).toMatchObject({
      statusCode: 409,
      code: 'room.not_called',
    });

    await open();
    const late = await join('late');
    const { draw, state } = await view();
    expect(state).toBe('open');
    expect(draw?.size).toBe(5);
    expect(await commitmentTo(draw!.seed)).toBe(before.commitment);
    const positions = await Promise.all(
      [...early, late].map(({ number }) => positionOf(number, draw!)),
    );
    expect(positions.slice(0, 5).toSorted()).toEqual([1, 2, 3, 4, 5]);
    expect(positions[5]).toBe(6);
  });

  it('happens once, and calls each number once, with several gates', async () => {
    const other = await startGate();
    for (let buyer = 0; buyer < 30; buyer++) {
      await join(`buyer-${buyer}`);
    }
    clock += MINUTE;
    await Promise.all([rooms.tick(), other.rooms.tick()]);
    clock += 1000;
    await Promise.all([rooms.tick(), other.rooms.tick()]);
    expect(await called()).toBe(10);
    expect(await valkey.pttl(gateKeys(eventId).caller)).not.toBe(-1);

    // A gate that comes too late with the draw does not move anybody
    await join('late');
    const { queue, last } = gateKeys(eventId);
    await valkey.eval(DRAW, 2, queue, last, clock + 60 * MINUTE);
    await rooms.tick();
    expect((await view()).draw?.size).toBe(30);
  });

  it('is announced with the same hash by every gate, also when two see the room first at the same time', async () => {
    eventId = randomUUID();
    await valkey.hset(ROOMS_KEY, eventId, 'org');
    await report();
    const other = await startGate();
    await Promise.all([rooms.tick(), other.rooms.tick()]);
    const theirs = (await other.app.inject(`/rooms/${eventId}`)).json<Json<RoomView>>();
    expect((await view()).commitment).toBe(theirs.commitment);
  });

  it('is undone when the organizer moved the opening in the same second, and draws everyone who is there by then', async () => {
    const early = await join('early');
    await open();
    await nextSecond();
    expect((await enter(early.place)).statusCode).toBe(200);
    const { commitment } = await view();

    await report({ opensAt: clock + MINUTE });
    await nextSecond();
    expect(await view()).toMatchObject({ state: 'waiting', called: 0, draw: null });
    expect((await enter(early.place)).json()).toMatchObject({ code: 'room.not_called' });
    // They come in again, and must not be counted twice
    expect(await valkey.exists(gateKeys(eventId).waits)).toBe(0);
    const later = await Promise.all(Array.from({ length: 20 }, (_, i) => join(`later-${i}`)));
    await open();
    const { draw, commitment: after } = await view();
    expect([draw?.size, after]).toEqual([21, commitment]);
    const positions = await Promise.all(
      [early, ...later].map(({ number }) => positionOf(number, draw!)),
    );
    expect(new Set(positions)).toEqual(new Set(Array.from({ length: 21 }, (_, i) => i + 1)));
    for (let second = 0; second < 3; second++) {
      await nextSecond();
    }
    expect((await enter(early.place)).statusCode).toBe(200);
  });

  it('starts anew for the next batch, with a seed that nobody has seen', async () => {
    const early = await join('early');
    await join('gone by then');
    await open();
    await nextSecond();
    expect((await enter(early.place)).statusCode).toBe(200);
    const first = await view();

    await report({ opensAt: clock + MINUTE, opensAgain: true });
    await nextSecond();
    const next = await view();
    expect(next).toMatchObject({ state: 'waiting', called: 0, draw: null });
    expect(next.commitment).not.toBe(first.commitment);
    // How long people waited the first time stays in the report
    expect(await valkey.exists(gateKeys(eventId).waits)).toBe(1);

    const again = await join('early');
    expect(again.number).toBe(1);
    await open();
    const { draw } = await view();
    expect(draw?.size).toBe(1);
    expect(await commitmentTo(draw!.seed)).toBe(next.commitment);
    await nextSecond();
    expect((await enter(again.place)).statusCode).toBe(200);
  });

  it('lets nobody in any more once it is undone, also not through a gate that has not heard of it', async () => {
    const early = await join('early');
    await open();
    await nextSecond();
    const other = await startGate();
    await other.rooms.tick();
    await report({ opensAt: clock + MINUTE });
    await nextSecond();
    expect((await post('admissions', { place: early.place }, other.app)).json()).toMatchObject({
      code: 'room.not_called',
    });
    expect(await valkey.exists(gateKeys(eventId).admitted)).toBe(0);
  });

  it('is not undone by a gate whose clock is a little behind, and says nothing of the draw before the opening', async () => {
    await join('asha');
    await open();
    clock -= 3000;
    await rooms.tick();
    expect(await view()).toMatchObject({ state: 'waiting', draw: null });
    clock += 3000;
    await rooms.tick();
    await join('late');
    expect((await view()).draw?.size).toBe(1);
  });

  it('is at once for sales without an opening time', async () => {
    await report({ opensAt: null });
    await nextSecond();
    const { place } = await join('asha');
    await nextSecond();
    expect((await enter(place)).statusCode).toBe(200);
  });
});

describe('being called', () => {
  it('gives an admission for this buyer and event, the same one when asked again', async () => {
    const { place } = await join('asha');
    await open();
    await nextSecond();
    const admitted = await enter(place);
    expect(admitted.statusCode).toBe(200);
    const { admission, expiresAt } = admitted.json<Json<RoomAdmission>>();
    expect(await verifyToken(key, 'admission', admission, new Date(clock))).toMatchObject({
      eventId,
      buyerId: 'asha',
    });
    clock += MINUTE;
    expect((await enter(place)).json<Json<RoomAdmission>>().expiresAt).toBe(expiresAt);
    expect((await enter(admission)).statusCode).toBe(401);
  });

  it('lasts as long as ever shortly before the event, since its end says when the turn began', async () => {
    const { place } = await join('asha');
    await open();
    await report({ opensAt: clock, startsAt: clock + 2 * MINUTE });
    await nextSecond();
    expect(Date.parse((await enter(place)).json<Json<RoomAdmission>>().expiresAt)).toBe(
      clock + 10 * MINUTE,
    );
  });

  it('is good for one visit: after it the buyer queues again, behind the others', async () => {
    const { place } = await join('asha');
    await join('meera');
    await open();
    await nextSecond();
    await enter(place);
    clock += 10 * MINUTE;
    expect((await enter(place)).json()).toMatchObject({ statusCode: 410, code: 'room.place_used' });
    expect((await enter(place)).statusCode).toBe(410);

    const again = await join('asha');
    expect(again.number).toBe(3);
    await nextSecond();
    expect(await called()).toBe(3);
    expect((await enter(place)).statusCode).toBe(410);
    expect((await enter(again.place)).statusCode).toBe(200);
  });

  it('gives a new number as soon as the turn is over, without a last try at the old one', async () => {
    const { place } = await join('asha');
    await open();
    await nextSecond();
    await enter(place);
    expect((await join('asha')).number).toBe(1);
    clock += 10 * MINUTE;
    expect((await join('asha')).number).toBe(2);
    expect((await enter(place)).statusCode).toBe(410);
  });

  it('lets no more in than there are places left, and the next when someone is done', async () => {
    await report({ placesLeft: 2 });
    const places = await Promise.all(['a', 'b', 'c'].map(join));
    await open();
    await nextSecond();
    const { draw, called: upTo } = await view();
    expect(upTo).toBe(2);
    const inOrder = await Promise.all(
      places.map(async (place) => ({ ...place, position: await positionOf(place.number, draw!) })),
    );
    const [first, second, third] = inOrder
      .toSorted((a, b) => a.position - b.position)
      .map(({ place }) => place);
    expect([
      (await enter(first!)).statusCode,
      (await enter(second!)).statusCode,
      (await enter(third!)).statusCode,
    ]).toEqual([200, 200, 409]);
    await nextSecond();
    expect(await called()).toBe(2);

    // What the API does when a buyer holds seats
    await valkey.zpopmin(gateKeys(eventId).inside);
    await nextSecond();
    expect((await enter(third!)).statusCode).toBe(200);
  });

  it('goes on with the next when those called do not come, and has no room for more when they come after all', async () => {
    await report({ placesLeft: 2 });
    const places = await Promise.all(['a', 'b', 'c', 'd'].map(join));
    await open();
    await nextSecond();
    await nextSecond();
    expect(await called()).toBe(2);
    clock += 31_000;
    await nextSecond();
    expect(await called()).toBe(4);
    const answers = await Promise.all(places.map(({ place }) => enter(place)));
    expect(answers.map(({ statusCode }) => statusCode).toSorted()).toEqual([200, 200, 503, 503]);
    const full = answers.find(({ statusCode }) => statusCode === 503)!;
    expect(full.json()).toMatchObject({ code: 'room.full' });
    expect(full.headers).toMatchObject({ 'retry-after': '5', 'cache-control': 'no-store' });
  });

  it('goes on with the next when those inside leave without buying', async () => {
    await report({ placesLeft: 2 });
    const places = await Promise.all(['a', 'b', 'c', 'd'].map(join));
    await open();
    await nextSecond();
    for (const { place } of places) {
      await enter(place);
    }
    expect(await valkey.zcard(gateKeys(eventId).inside)).toBe(2);
    clock += 10 * MINUTE;
    await nextSecond();
    expect(await called()).toBe(4);
  });

  it('is slower while any API process is slow, and faster again after that', async () => {
    for (let buyer = 0; buyer < 40; buyer++) {
      await join(`buyer-${buyer}`);
    }
    await holdsTake({ 'api-1': 5, 'api-2': 80 });
    await open();
    await nextSecond();
    expect(await called()).toBe(5);
    await valkey.hdel(gateKeys(eventId).holdSpeed, 'api-2');
    await nextSecond();
    expect(await called()).toBe(10);
    await nextSecond();
    expect(await called()).toBe(25);
  });

  it.each([
    ['tickets are sold out', () => report({ placesLeft: 0, opensAt: clock }), 'sold_out'],
    ['sales are closed', () => report({ status: 'closed', opensAt: clock }), 'closed'],
    ['no API reports the event', () => valkey.del(gateKeys(eventId).event), 'open'],
  ])('waits while %s', async (_, happens, state) => {
    await join('asha');
    await open();
    await happens();
    await nextSecond();
    expect(await view()).toMatchObject({ called: 0, state });
  });

  it('happens by itself once the gate runs', async () => {
    await report({ opensAt: null });
    const { place } = await join('asha');
    rooms.start();
    await expect.poll(async () => (await view()).called, { timeout: 20_000 }).toBe(1);
    await rooms.stop();
    expect((await enter(place)).statusCode).toBe(200);
  });
});

describe('asking too often', () => {
  it('slows one account, whatever it asks for, and not its neighbour', async () => {
    const { place } = await join('asha');
    expect(await joinTimes(20, 'asha')).toBe(9);
    const slowed = await enter(place);
    expect(slowed.json()).toMatchObject({ statusCode: 429, code: 'rate_limited' });
    expect(slowed.headers['cache-control']).toBe('no-store');
    expect(await joinTimes(10, 'meera')).toBe(10);
  });

  it('lets the account ask as often as before once the time it was told to wait is over', async () => {
    await joinTimes(10, 'asha');
    const seconds = Number(
      (await post('places', { pass: await sign('pass', 'asha') })).headers['retry-after'],
    );
    expect(seconds).toBeGreaterThanOrEqual(1);
    expect(seconds).toBeLessThanOrEqual(10);
    clock += seconds * 1000;
    expect(await joinTimes(20, 'asha')).toBe(10);
  });

  it('does not keep anybody waiting for long when the clock of the machine is set back', async () => {
    expect(await joinTimes(20, 'asha')).toBe(10);
    clock -= 60 * MINUTE;
    expect(await joinTimes(20, 'asha')).toBe(10);
  });

  it('never refuses the answer for everyone', async () => {
    await joinTimes(20, 'asha');
    const answers = await Promise.all(
      Array.from({ length: 100 }, () => gate.inject(`/rooms/${eventId}`)),
    );
    expect(new Set(answers.map(({ statusCode }) => statusCode))).toEqual(new Set([200]));
  });

  it('refuses a bad note as before, and holds it against nobody', async () => {
    const { place } = await join('asha');
    const elsewhere = { eventId: randomUUID(), number: 1 };
    for (const [path, body] of [
      ['places', { pass: await sign('pass', 'asha', elsewhere) }],
      ['places', { pass: await sign('pass', 'asha', { until: clock }) }],
      ['places', { pass: place }],
      ['admissions', { place: await sign('place', 'asha', elsewhere) }],
      ['admissions', { place: 'nonsense' }],
    ] as const) {
      const answers = await Promise.all(Array.from({ length: 11 }, () => post(path, body)));
      expect(new Set(answers.map(({ statusCode }) => statusCode))).toEqual(new Set([401]));
    }
    expect(await joinTimes(20, 'asha')).toBe(9);
  });
});

describe('when something is down', () => {
  it('says so, and not that sales are closed, when no API has told a new gate about the event', async () => {
    await valkey.del(gateKeys(eventId).event);
    const fresh = await startGate();
    await expect(fresh.rooms.tick()).rejects.toThrow('No API has reported');
    await expectCachedRefusal(fresh.app);
    expect((await post('places', { pass: await sign('pass', 'asha') }, fresh.app)).statusCode).toBe(
      503,
    );
  });

  it('does not say that a room is gone before it has read which ones there are', async () => {
    const fresh = await startGate();
    await expectCachedRefusal(fresh.app);
    await fresh.rooms.tick();
    expect((await fresh.app.inject(`/rooms/${eventId}`)).statusCode).toBe(200);
  });

  it('asks to come back when Valkey does not answer', async () => {
    const gone = valkey.duplicate();
    await gone.ping();
    const { app } = await startGate(gone);
    gone.disconnect();
    const answer = await post('places', { pass: await sign('pass', 'asha') }, app);
    expect(answer.json()).toMatchObject({ statusCode: 503, code: 'room.unavailable' });
    expect(answer.headers['retry-after']).toBe('5');
  });

  it('publishes a new hash with a new seed when Valkey has lost the room', async () => {
    const { commitment } = await view();
    await valkey.del(gateKeys(eventId).queue);
    await join('asha');
    await open();
    const after = await view();
    expect(after.commitment).not.toBe(commitment);
    expect(await commitmentTo(after.draw!.seed)).toBe(after.commitment);
  });
});

describe('the answer for everyone', () => {
  it('may be kept for a second, and says nothing about anyone', async () => {
    await join('asha');
    const answer = await gate.inject({ url: `/rooms/${eventId}`, headers: { origin: WEB_URL } });
    expect(answer.headers).toMatchObject({
      'cache-control': 'public, max-age=1',
      'access-control-allow-origin': WEB_URL,
      'x-content-type-options': 'nosniff',
    });
    expect(Object.keys(answer.json()).toSorted()).toEqual([
      'called',
      'commitment',
      'draw',
      'now',
      'opensAt',
      'state',
    ]);
  });

  it('is not there for an event without a waiting room, which may be kept for a second too', async () => {
    const answer = await gate.inject(`/rooms/${randomUUID()}`);
    expect([answer.statusCode, answer.headers['cache-control']]).toEqual([
      404,
      'public, max-age=1',
    ]);
    expect((await gate.inject('/rooms/not-an-event')).statusCode).toBe(400);
  });

  it('counts for the fairness report how long the people of the draw waited, each of them once', async () => {
    const waits = () => valkey.hgetall(gateKeys(eventId).waits);
    const early = await join('early');
    const patient = await join('patient');
    await open();
    await nextSecond();
    const late = await join('late');
    await enter(early.place);
    await enter(early.place);
    expect(await waits()).toEqual({ 0: '1' });
    clock += 3 * MINUTE + 40_000;
    await nextSecond();
    await enter(patient.place);
    expect((await enter(late.place)).statusCode).toBe(200);
    expect(await waits()).toEqual({ 0: '1', 3: '1' });
  });

  it('forgets a room a day after its sales end', async () => {
    await report({ salesEndAt: clock + 90 * MINUTE });
    const { place } = await join('asha');
    await open();
    await nextSecond();
    await enter(place);
    const { salesEndAt } = JSON.parse((await valkey.get(gateKeys(eventId).event))!) as RoomEvent;
    const {
      event: _event,
      holdSpeed: _holdSpeed,
      caller: _caller,
      waits,
      ...own
    } = gateKeys(eventId);
    for (const name of Object.values(own)) {
      expect([name, await valkey.pexpiretime(name)]).toEqual([
        name,
        salesEndAt! + 24 * 60 * MINUTE,
      ]);
    }
    expect(await valkey.pexpiretime(waits)).toBe(salesEndAt! + 90 * 24 * 60 * MINUTE);
  });
});
