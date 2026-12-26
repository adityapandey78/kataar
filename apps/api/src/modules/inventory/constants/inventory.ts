import type { ValueOf } from '@kataar/shared';

export const RELEASE_ACTION = {
  FREE_INVENTORY: 'free_inventory',
  NOTHING: 'nothing',
} as const;
export type ReleaseAction = ValueOf<typeof RELEASE_ACTION>;

export const BUCKET_CHOICE = {
  /** One that nobody else is changing at this moment. */
  UNUSED: 'unused',
  /** Waits for its turn: what somebody is taking right now may still come back. */
  ANY: 'any',
} as const;
export type BucketChoice = ValueOf<typeof BUCKET_CHOICE>;

export const HELD_TICKETS_BECOME = {
  SOLD: 'sold',
  FREE: 'free',
} as const;
export type HeldTicketsBecome = ValueOf<typeof HELD_TICKETS_BECOME>;

export const LIVE_SEAT_STATE = {
  FREE: 'free',
  TAKEN: 'taken',
} as const;
export type LiveSeatState = ValueOf<typeof LIVE_SEAT_STATE>;
