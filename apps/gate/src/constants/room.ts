import type { ValueOf } from '@kataar/shared';

/** Why somebody is not let in. The script in Valkey answers with the same words. */
export const ROOM_REFUSAL = {
  NOT_CALLED: 'not_called',
  USED: 'used',
  FULL: 'full',
  CLOSED: 'closed',
} as const;
export type RoomRefusal = ValueOf<typeof ROOM_REFUSAL>;

/** This process has not read the list of rooms yet, so it cannot say that there is none. */
export const ROOMS_UNREAD = 'unread';
