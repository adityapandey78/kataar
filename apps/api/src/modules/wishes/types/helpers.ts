import type { savedEvents, ticketWaits } from '@/common/db/schema/index.js';

export type List = typeof savedEvents | typeof ticketWaits;

export interface Room {
  userId: string;
  /** The one that is to be added. When it is there already it takes no more room. */
  eventId: string;
  most: number;
  /** Events of theirs that are over, which go now. */
  over: string[];
  /** What to say when there is none. */
  full: string;
}
