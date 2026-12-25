import { randomBytes } from 'node:crypto';
import {
  ADMISSION_MS,
  commitmentTo,
  DAY_MS,
  EVENT_STATUS,
  MINUTE_MS,
  positionOf,
  ROOM_STATE,
  type RoomEvent,
  ROOMS_KEY,
  type RoomState,
  type RoomView,
  salesEndOf,
} from '@kataar/shared';
import { maxBuyersInside, FIRST_RATE, planNextCall } from './calling.ts';
import { ROOM_REFUSAL, ROOMS_UNREAD } from './constants/room.ts';
import { gateKeys } from './keys.ts';
import { ADMIT, CALL, DRAW, JOIN, UNDO_DRAW } from './scripts.ts';
import type { Admission, RoomsOptions, Room } from './types/gate.ts';

const TICK_MS = 1000;
/** Whoever was called and is not here after this long is not waited for. */
const EXPECTED_MS = 30_000;
/** So far the clocks of two gates may be apart. */
const CLOCKS_APART_MS = 5_000;
/** How long a room is kept once its sales end. */
const KEPT_MS = DAY_MS;
/** The organizer reads how long people waited later too. */
const WAITS_KEPT_MS = 90 * KEPT_MS;

/** Hands out numbers and calls them. All state is in Valkey, so any number of processes can do this side by side. */
export class Rooms {
  private readonly rooms = new Map<string, Room>();
  /** Every event with a room, also those no API has told us about yet. Null until this process has read the list. */
  private listed: ReadonlySet<string> | null = null;
  private readonly options: RoomsOptions;
  private timer: NodeJS.Timeout | null = null;
  private ticking: Promise<void> | null = null;

  constructor(options: RoomsOptions) {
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
    const room = await this.findRoom(eventId);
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
    const now = this.options.now();
    const room = await this.findRoom(eventId);
    if (!room || stateOf(room, now) === ROOM_STATE.CLOSED) {
      return { refused: ROOM_REFUSAL.CLOSED };
    }
    if (!(await isCalled(room, number, now))) {
      return { refused: ROOM_REFUSAL.NOT_CALLED };
    }

    const { admitted, inside, places, queue, waits } = gateKeys(eventId);
    const salesEndAt = salesEndOf(room.event);
    // Also when sales end before that: the API tells from it when the turn began
    const until = now + ADMISSION_MS;
    const answer = String(
      await this.options.valkey.eval(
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
        maxBuyersInside(room.event.placesLeft),
        minutesWaited(room, number, now) ?? '',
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
    const room = await this.readRoom(eventId);
    if (!room) {
      return;
    }
    const { event, size } = room;
    const now = this.options.now();
    if (size === null) {
      const isDrawDue = event.opensAt === null || now >= event.opensAt;
      if (!isDrawDue) {
        return;
      }
      await this.draw(eventId, event);
      await this.readRoom(eventId);
      return;
    }
    switch (stateOf(room, now)) {
      case ROOM_STATE.WAITING:
        await this.undoDraw(eventId, now);
        break;
      case ROOM_STATE.OPEN:
        if (!(await this.isCaller(eventId))) {
          return;
        }
        await this.callNext(eventId, event);
        break;
      case ROOM_STATE.SOLD_OUT:
      case ROOM_STATE.CLOSED:
        return;
    }
    await this.readRoom(eventId);
  }

  private async draw(eventId: string, event: RoomEvent): Promise<void> {
    const { queue, last } = gateKeys(eventId);
    await this.options.valkey.eval(DRAW, 2, queue, last, salesEndOf(event) + KEPT_MS);
  }

  private async undoDraw(eventId: string, now: number): Promise<void> {
    const keys = gateKeys(eventId);
    await this.options.valkey.eval(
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
      now,
      CLOCKS_APART_MS,
    );
  }

  /** One process a second, whichever is first. */
  private async isCaller(eventId: string): Promise<boolean> {
    const { caller } = gateKeys(eventId);
    return (await this.options.valkey.set(caller, '1', 'PX', TICK_MS - 100, 'NX')) !== null;
  }

  private async callNext(eventId: string, event: RoomEvent): Promise<void> {
    const { valkey } = this.options;
    const keys = gateKeys(eventId);
    const now = this.options.now();
    await valkey.zremrangebyscore(keys.inside, '-inf', now);
    const [last, queue, inside, holdSpeeds, isReported, [oldestCall]] = await Promise.all([
      valkey.get(keys.last),
      valkey.hgetall(keys.queue),
      valkey.zcard(keys.inside),
      valkey.hvals(keys.holdSpeed),
      valkey.exists(keys.event),
      valkey.zrangebyscore(keys.calls, now - EXPECTED_MS, '+inf', 'LIMIT', 0, 1),
    ]);
    const called = Number(queue.called ?? 0);
    const arrived = Number(queue.arrived ?? 0);
    // As it was when the oldest call was made for which somebody may still be on their way
    const [, calledThen = called, arrivedThen = arrived] = oldestCall?.split(':').map(Number) ?? [];
    const next = planNextCall({
      waiting: Math.max(0, Number(last ?? 0) - called),
      inside,
      expected: Math.max(0, called - calledThen - (arrived - arrivedThen)),
      placesLeft: event.placesLeft,
      rate: Number(queue.rate ?? FIRST_RATE),
      slowestHoldMs: isReported === 0 ? null : Math.max(0, ...holdSpeeds.map(Number)),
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

  private async findRoom(eventId: string): Promise<Room | null> {
    return this.rooms.get(eventId) ?? this.readRoom(eventId);
  }

  private async readRoom(eventId: string): Promise<Room | null> {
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

/** Whether the calls so far have reached this number's place in the draw. */
const isCalled = async (room: Room, number: number, now: number): Promise<boolean> => {
  const { seed, size, called } = room;
  if (size === null || stateOf(room, now) === ROOM_STATE.WAITING) {
    return false;
  }
  return (await positionOf(number, { seed, size })) <= called;
};

/** Since the opening. Null for whoever came later, and did not wait since then. */
const minutesWaited = ({ event, size }: Room, number: number, now: number): number | null => {
  if (event.opensAt === null || size === null || number > size) {
    return null;
  }
  return Math.max(0, Math.floor((now - event.opensAt) / MINUTE_MS));
};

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
