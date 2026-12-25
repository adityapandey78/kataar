import type { DiscoveredEvent } from './discover.ts';

/** What one person keeps for later, by the ids of the events: enough for the signs on cards and pages. */
export interface Wishes {
  saved: string[];
  /** They hear when places come back. */
  waits: string[];
}

/** One date. The other dates of its series are not theirs, so `series` is null. */
export interface WishedEvent extends DiscoveredEvent {
  saved: boolean;
  waits: boolean;
  /** Its organizer has called it off. */
  cancelled: boolean;
}

export interface WishedEvents {
  /** What is not over yet, the next one first. */
  events: WishedEvent[];
  now: Date;
}
