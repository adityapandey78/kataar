import type { RoomEvent } from '@kataar/shared';

/** A published event with a waiting room. */
export interface EventWithRoom {
  status: RoomEvent['status'];
  salesOpenAt: Date | null;
  startsAt: Date;
  salesEndAt: Date | null;
  holdTtlSeconds: number;
  maxTicketsPerPerson: number | null;
}
