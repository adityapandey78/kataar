import type { ValueOf } from '@kataar/shared';

export const ROOM_STEP = {
  ASKING: 'asking',
  OUTSIDE: 'outside',
  LOBBY: 'lobby',
  DRAWING: 'drawing',
  IN_QUEUE: 'line',
  /** It is their turn, and they are being let in. Longer than a moment only when everyone inside is still choosing. */
  CALLED: 'called',
  INSIDE: 'inside',
  OVER: 'over',
  /** They keep their place: tickets come back when someone does not pay. */
  SOLD_OUT: 'sold_out',
} as const;

export const ENTRY_REFUSAL = {
  TURN_OVER: 'turn_over',
  PLACE_LOST: 'place_lost',
  TRY_AGAIN: 'try_again',
} as const;
export type EntryRefusal = ValueOf<typeof ENTRY_REFUSAL>;

export const QUEUE_SCENE = {
  CROWD: 'crowd',
  QUEUE: 'line',
  OPEN: 'open',
} as const;
export type QueueScene = ValueOf<typeof QUEUE_SCENE>;

/** A crowd that learns of a change in the same moment asks for the event over so long. */
export const REFETCH_SPREAD_MS = 30_000;
