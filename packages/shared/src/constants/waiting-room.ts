import type { ValueOf } from '../types/helpers.ts';
import { MINUTE_MS } from './durations.ts';

export const TOKEN_PURPOSE = { PASS: 'pass', PLACE: 'place', ADMISSION: 'admission' } as const;
export type TokenPurpose = ValueOf<typeof TOKEN_PURPOSE>;

/** `sold_out` can end again: tickets come back when someone does not pay. */
export const ROOM_STATE = {
  WAITING: 'waiting',
  OPEN: 'open',
  SOLD_OUT: 'sold_out',
  CLOSED: 'closed',
} as const;
export type RoomState = ValueOf<typeof ROOM_STATE>;

export const ADMISSION_MS = 10 * MINUTE_MS;
export const ADMISSION_HEADER = 'x-kataar-admission';
