import type { Picture } from './media.ts';

/** Somebody on stage, or a whole band: one entry of an event's list. */
export interface Performer {
  /** Stays when the list is saved again and this id is sent along. An entry that all dates of a series have may have the same one on each. */
  id: string;
  name: string;
  /** What they do there, in the organizer's words. */
  role: string | null;
  /** Null: we draw one. */
  picture: Picture | null;
}

/** Who pays for an event besides its visitors. */
export interface Sponsor extends Performer {
  /** Their own page, always https. Kataar links to it and never opens it. */
  link: string | null;
}

/** Whom an organizer names on an event, in the order they chose. */
export interface EventPeople {
  performers: Performer[];
  sponsors: Sponsor[];
}
