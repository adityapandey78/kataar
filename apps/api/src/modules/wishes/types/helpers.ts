import type { savedEvents, ticketWaits } from '@/common/db/schema/index.js';

export type WishTable = typeof savedEvents | typeof ticketWaits;

export interface RoomRequest {
  userId: string;
  /** The one that is to be added. When it is there already it takes no more room. */
  eventId: string;
  maxEvents: number;
  /** Events of theirs that are over, which go now. */
  overEventIds: string[];
  fullMessage: string;
}
