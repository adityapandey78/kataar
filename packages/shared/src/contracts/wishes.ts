import type { DiscoveredEvent } from './discover.ts';

export interface Wishes {
  saved: string[];
  waits: string[];
}

/** The other dates of its series are not theirs, so `series` is null. */
export interface WishedEvent extends DiscoveredEvent {
  saved: boolean;
  waits: boolean;
  cancelled: boolean;
}

export interface WishedEvents {
  events: WishedEvent[];
  now: Date;
}
