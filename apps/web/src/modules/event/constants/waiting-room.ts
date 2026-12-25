import type { ValueOf } from '@kataar/shared';

/** Where the buyer stands with the event's waiting room. */
export const ROOM_STEP = {
  /** Not known yet: the session or the room has not answered. */
  ASKING: 'asking',
  /** Has not joined, or is signed out. */
  OUTSIDE: 'outside',
  /** Joined before the opening. */
  LOBBY: 'lobby',
  /** Sales have opened, and the draw is a moment away. */
  DRAWING: 'drawing',
  IN_QUEUE: 'line',
  /** It is their turn, and they are being let in. Longer than a moment only when everyone inside is still choosing. */
  CALLED: 'called',
  INSIDE: 'inside',
  /** Their time is up, or they have bought. They may join again, at the end. */
  OVER: 'over',
  /** They keep their place: tickets come back when someone does not pay. */
  SOLD_OUT: 'sold_out',
} as const;
export type RoomStepName = ValueOf<typeof ROOM_STEP>;

/** What it means when the gate does not let in someone who was called. */
export const ENTRY_REFUSAL = {
  TURN_OVER: 'turn_over',
  PLACE_LOST: 'place_lost',
  TRY_AGAIN: 'try_again',
} as const;
export type EntryRefusal = ValueOf<typeof ENTRY_REFUSAL>;

export const QUEUE_SCENE = {
  /** Nobody has a place yet, and the show is behind them. */
  CROWD: 'crowd',
  /** Everyone in order, the show at the far end. */
  QUEUE: 'line',
  /** Nobody is left in between. */
  OPEN: 'open',
} as const;
export type QueueScene = ValueOf<typeof QUEUE_SCENE>;
