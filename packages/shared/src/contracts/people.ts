import type { Picture } from './media.ts';

/** Somebody on stage, or a whole band. */
export interface Performer {
  /** Stays when the list is saved again and this id is sent along. An entry that all dates of a series have may have the same one on each. */
  id: string;
  name: string;
  role: string | null;
  /** Null: we draw one. */
  picture: Picture | null;
}

export interface Sponsor extends Performer {
  /** Their own page, always https. Kataar links to it and never opens it. */
  link: string | null;
}

/** In the order the organizer chose. */
export interface EventPeople {
  performers: Performer[];
  sponsors: Sponsor[];
}
