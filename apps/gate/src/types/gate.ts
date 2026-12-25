import type { Redis } from 'ioredis';
import type { HmacKey, RoomEvent } from '@kataar/shared';
import type { RoomRefusal } from '../constants/room.ts';
import type { Rooms } from '../rooms.ts';

export interface QueueState {
  /** Not called yet. */
  waiting: number;
  /** Choosing seats now. */
  inside: number;
  /** Called a moment ago and not here yet. */
  expected: number;
  placesLeft: number;
  /** People a second, as far as we know what the API can take. */
  rate: number;
  /** The p99 of the slowest API process for this event, 0 when nobody is holding seats. Null when no API reports the event. */
  slowestHoldMs: number | null;
}

/** What this process last read of a room. Every question a waiting browser asks is answered from it. */
export interface Room {
  event: RoomEvent;
  /** Nobody may know it before the draw. */
  seed: string;
  commitment: string;
  /** How many are in the draw. Null until there is one. */
  size: number | null;
  called: number;
}

export type Admission = { until: number } | { refused: RoomRefusal };

/** How many seconds an account has to wait before it may ask again. 0 when it may ask now, and then this counts as asking. */
export type RequestLimiter = (buyerId: string) => number;

export interface RoomsOptions {
  valkey: Redis;
  now(): number;
  onError(error: unknown): void;
}

export interface AppOptions {
  rooms: Rooms;
  key: HmacKey;
  webUrl: string;
  now(): number;
  isReady(): Promise<boolean>;
  logger?: boolean;
}
