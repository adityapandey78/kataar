import type { ValueOf } from '@kataar/shared';

/** What releasing a hold has to do. */
export const RELEASE_ACTION = {
  FREE_INVENTORY: 'free_inventory',
  NOTHING: 'nothing',
} as const;
export type ReleaseAction = ValueOf<typeof RELEASE_ACTION>;

/** Which part of a batch a buyer takes from. */
export const BUCKET_CHOICE = {
  /** One that nobody else is changing at this moment. */
  UNUSED: 'unused',
  /** Waits for its turn: what somebody is taking right now may still come back. */
  ANY: 'any',
} as const;
export type BucketChoice = ValueOf<typeof BUCKET_CHOICE>;

/** What becomes of held tickets. */
export const HELD_TICKETS_BECOME = {
  SOLD: 'sold',
  FREE: 'free',
} as const;
export type HeldTicketsBecome = ValueOf<typeof HELD_TICKETS_BECOME>;

/** What the live seat map shows. */
export const LIVE_SEAT_STATE = {
  FREE: 'free',
  TAKEN: 'taken',
} as const;
export type LiveSeatState = ValueOf<typeof LIVE_SEAT_STATE>;
