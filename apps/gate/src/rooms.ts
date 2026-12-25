import { randomBytes } from 'node:crypto';
import type { Redis } from 'ioredis';
import {
  ADMISSION_MS,
  commitmentTo,
  EVENT_STATUS,
  positionOf,
  ROOM_STATE,
  type RoomEvent,
  ROOMS_KEY,
  type RoomState,
  type RoomView,
  salesEndOf,
} from '@kataar/shared';
import { capacity, FIRST_RATE, nextCall } from './calling.ts';
import { ROOM_REFUSAL, type RoomRefusal, ROOMS_UNREAD } from './constants/room.ts';
import { gateKeys } from './keys.ts';
import { ADMIT, CALL, DRAW, JOIN, UNDO_DRAW } from './scripts.ts';

const TICK_MS = 1000;
/** Whoever was called and is not here after this long is not waited for. */
const EXPECTED_MS = 30_000;
/** So far the clocks of two gates may be apart. */
const CLOCKS_APART_MS = 5_000;
/** How long a room is kept once its sales end. */
const KEPT_MS = 24 * 60 * 60 * 1000;
/** The organizer reads how long people waited later too. */
const WAITS_KEPT_MS = 90 * KEPT_MS;

/** What this process last read of a room. Every question a waiting browser asks is answered from it. */
interface Room {
  event: RoomEvent;
  /** Nobody may know it before the draw. */
  seed: string;
  commitment: string;
  /** How many are in the draw. Null until there is one. */
  size: number | null;
  called: number;
}

export type Admission = { until: number } | { refused: RoomRefusal };

interface Options {
  valkey: Redis;
  now(): number;
  onError(error: unknown): void;
}

/** Hands out numbers and calls them. All state is in Valkey, so any number of processes can do this side by side. */
export class Rooms {
  private readonly rooms = new Map<string, Room>();
  /** Every event with a room, also those no API has told us about yet. Null until this process has read the list. */
  private listed: ReadonlySet<string> | null = null;
  private readonly options: Options;
  private timer: NodeJS.Timeout | null = null;
  private ticking: Promise<void> | null = null;

  constructor(options: Options) {
    this.options = options;
  }

  start(): void {
    const next = () => {
      this.ticking ??= this.tick()
        .catch(this.options.onError)
        .finally(() => (this.ticking = null));
    };
    next();
    this.timer = setInterval(next, TICK_MS);
  }

  async stop(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
    }
    await this.ticking;
  }

  /**
   * Anyone may ask this, about any id and all the time, so it is answered from memory and never asks Valkey. Null when there is no
   * such room. To someone who waits that means that their place is lost, so a gate that cannot know it yet says so.
   */
  view(eventId: string): RoomView | typeof ROOMS_UNREAD | null {
    const room = this.rooms.get(eventId);
    if (!room) {
      return this.listed?.has(eventId) === false ? null : ROOMS_UNREAD;
    }
    const now = this.options.now();
    const { event, called, commitment, seed, size } = room;
    const state = stateOf(room, now);
    const draw = size === null || state === ROOM_STATE.WAITING ? null : { seed, size };
    return {
      state,
      opensAt: event.opensAt === null ? null : new Date(event.opensAt),
      called,
      commitment,
      draw,
      now: new Date(now),
    };
  }

  /** The buyer's number, and whether it is a new one. Null when there is no room to join, or not any more. */
  async join(
    eventId: string,
    buyerId: string,
  ): Promise<{ number: number; isNew: boolean; until: number } | null> {
    const now = this.options.now();
    const room = await this.find(eventId);
    if (!room || stateOf(room, now) === ROOM_STATE.CLOSED) {
      return null;
    }
    const until = salesEndOf(room.event);
    const keys = gateKeys(eventId);
    const [number, isNew] = (await this.options.valkey.eval(
      JOIN,
      3,
      keys.places,
      keys.last,
      keys.admitted,
      until + KEPT_MS,
      buyerId,
      now,
    )) as [number, number];
    return { number, isNew: isNew === 1, until };
  }

  async admit(eventId: string, buyerId: string, number: number): Promise<Admission> {
    const { valkey } = this.options;
    const now = this.options.now();
    const room = await this.find(eventId);
    const state = room && stateOf(room, now);
    if (!room || state === ROOM_STATE.CLOSED) {
      return { refused: ROOM_REFUSAL.CLOSED };
    }
    const { seed, size, called } = room;
    if (
      state === ROOM_STATE.WAITING ||
      size === null ||
      (await positionOf(number, { seed, size })) > called
    ) {
      return { refused: ROOM_REFUSAL.NOT_CALLED };
    }

    const keys = gateKeys(eventId);
    const { opensAt, placesLeft } = room.event;
    const salesEndAt = salesEndOf(room.event);
    const until = now + ADMISSION_MS; // also when sales end before that: the API tells from it when the turn began
    // Whoever came later did not wait since the opening
    const waited =
      opensAt === null || number > size ? '' : Math.max(0, Math.floor((now - opensAt) / 60_000));
    const { admitted, inside, places, queue, waits } = keys;
    const answer = String(
      await valkey.eval(
        ADMIT,
        5,
        admitted,
        inside,
        places,
        queue,
        waits,
        salesEndAt + KEPT_MS,
        buyerId,
        number,
        now,
        until,
        capacity(placesLeft),
        waited,
        salesEndAt + WAITS_KEPT_MS,
      ),
    );
    switch (answer) {
      case ROOM_REFUSAL.NOT_CALLED:
      case ROOM_REFUSAL.USED:
      case ROOM_REFUSAL.FULL:
        return { refused: answer };
      default:
        return { until: Number(answer) };
    }
  }

  /** Reads every room again, opens those whose time has come, and calls the next ones. */
  async tick(): Promise<void> {
    const eventIds = await this.options.valkey.hkeys(ROOMS_KEY);
    const listed = new Set(eventIds);
    this.listed = listed;
    for (const eventId of this.rooms.keys()) {
      if (!listed.has(eventId)) {
        this.rooms.delete(eventId);
      }
    }
    const results = await Promise.allSettled(eventIds.map((eventId) => this.advance(eventId)));
    for (const result of results) {
      if (result.status === 'rejected') {
        this.options.onError(result.reason);
      }
    }
  }

  private async advance(eventId: string): Promise<void> {
    const { valkey, now } = this.options;
    const room = await this.read(eventId);
    if (!room) {
      return;
    }
    const { event, size } = room;
    const keys = gateKeys(eventId);
    if (size === null && (event.opensAt === null || now() >= event.opensAt)) {
      await valkey.eval(DRAW, 2, keys.queue, keys.last, salesEndOf(event) + KEPT_MS);
    } else if (size !== null && stateOf(room, now()) === ROOM_STATE.WAITING) {
      await valkey.eval(
        UNDO_DRAW,
        8,
        keys.queue,
        keys.event,
        keys.admitted,
        keys.inside,
        keys.calls,
        keys.waits,
        keys.places,
        keys.last,
        now(),
        CLOCKS_APART_MS,
      );
    } else if (size !== null && stateOf(room, now()) === ROOM_STATE.OPEN) {
      // One process a second, whichever is first
      if (!(await valkey.set(keys.caller, '1', 'PX', TICK_MS - 100, 'NX'))) {
        return;
      }
      await this.call(eventId, event);
    } else {
      return;
    }
    await this.read(eventId);
  }

  private async call(eventId: string, event: RoomEvent): Promise<void> {
    const { valkey } = this.options;
    const keys = gateKeys(eventId);
    const now = this.options.now();
    await valkey.zremrangebyscore(keys.inside, '-inf', now);
    const [last, queue, inside, speeds, isReporting, [earlier]] = await Promise.all([
      valkey.get(keys.last),
      valkey.hgetall(keys.queue),
      valkey.zcard(keys.inside),
      valkey.hvals(keys.holdSpeed),
      valkey.exists(keys.event),
      valkey.zrangebyscore(keys.calls, now - EXPECTED_MS, '+inf', 'LIMIT', 0, 1),
    ]);
    const called = Number(queue.called ?? 0);
    const arrived = Number(queue.arrived ?? 0);
    const [, calledThen = called, arrivedThen = arrived] = earlier?.split(':').map(Number) ?? [];
    const next = nextCall({
      waiting: Math.max(0, Number(last ?? 0) - called),
      inside,
      expected: Math.max(0, called - calledThen - (arrived - arrivedThen)),
      placesLeft: event.placesLeft,
      rate: Number(queue.rate ?? FIRST_RATE),
      slowestHoldMs: isReporting === 0 ? null : Math.max(0, ...speeds.map(Number)),
    });
    await valkey.eval(
      CALL,
      2,
      keys.queue,
      keys.calls,
      salesEndOf(event) + KEPT_MS,
      called,
      called + next.call,
      next.rate,
      now - EXPECTED_MS,
      now,
      `${now}:${called}:${arrived}`,
    );
  }

  private async find(eventId: string): Promise<Room | null> {
    return this.rooms.get(eventId) ?? this.read(eventId);
  }

  private async read(eventId: string): Promise<Room | null> {
    const { valkey } = this.options;
    const keys = gateKeys(eventId);
    const [reported, queue] = await Promise.all([
      valkey.get(keys.event),
      valkey.hgetall(keys.queue),
    ]);
    // While no API reports, people keep their place and see what was last known
    const before = this.rooms.get(eventId);
    const event = reported ? (JSON.parse(reported) as RoomEvent) : before?.event;
    if (!event) {
      if (await valkey.hexists(ROOMS_KEY, eventId)) {
        throw new Error(`No API has reported the event of room ${eventId}`);
      }
      return null;
    }
    const seed = queue.seed ?? (await this.chooseSeed(eventId, event));
    const room: Room = {
      event,
      seed,
      commitment: before?.seed === seed ? before.commitment : await commitmentTo(seed),
      size: queue.size === undefined ? null : Number(queue.size),
      called: Number(queue.called ?? 0),
    };
    this.rooms.set(eventId, room);
    return room;
  }

  /** The first process to ask decides. */
  private async chooseSeed(eventId: string, event: RoomEvent): Promise<string> {
    const { valkey } = this.options;
    const { queue } = gateKeys(eventId);
    await valkey.hsetnx(queue, 'seed', randomBytes(32).toString('base64url'));
    await valkey.pexpireat(queue, salesEndOf(event) + KEPT_MS);
    return (await valkey.hget(queue, 'seed'))!;
  }
}

const stateOf = ({ event, size }: Room, now: number): RoomState => {
  if (event.status === EVENT_STATUS.CLOSED || now >= salesEndOf(event)) {
    return ROOM_STATE.CLOSED;
  }
  // Drawn or not: the organizer may have moved the opening in the very second of the draw
  if (size === null || (event.opensAt !== null && now < event.opensAt)) {
    return ROOM_STATE.WAITING;
  }
  return event.placesLeft > 0 ? ROOM_STATE.OPEN : ROOM_STATE.SOLD_OUT;
};
