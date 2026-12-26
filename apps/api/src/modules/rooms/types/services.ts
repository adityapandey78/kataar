import type { RoomEvent } from '@kataar/shared';

export interface EventWithRoom {
  status: RoomEvent['status'];
  salesOpenAt: Date | null;
  startsAt: Date;
  salesEndAt: Date | null;
  holdTtlSeconds: number;
  maxTicketsPerPerson: number | null;
}
