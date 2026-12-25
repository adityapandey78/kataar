import type { ValueOf } from '../helpers/values-of.ts';
import { LISTING_POINT } from './listing.ts';

/** The shelves of a city. Nothing reaches "picked" by itself. */
export const SHELF_NAME = { WEEKEND: 'weekend', PICKED: 'picked', FRESH: 'fresh' } as const;
export type ShelfName = ValueOf<typeof SHELF_NAME>;

/** Why an event is not on a shelf that it fits. */
export const SHELF_MISS = {
  /** Its city has too few for any shelf. */
  FEW_EVENTS: 'few_events',
  SOLD_OUT: 'sold_out',
  /** Its listing lacks something. */
  MISSING: 'missing',
  /** One organizer has two places at most, and these have them. */
  YOURS: 'yours',
  /** So many that start earlier. */
  FULL: 'full',
  /** Too few would stand on it, so it is not there. */
  SHORT: 'short',
} as const;

/** What a shelf asks of an event where there is enough to choose from. */
export const LISTING_PART = {
  POSTER: LISTING_POINT.POSTER,
  ABOUT: LISTING_POINT.ABOUT,
  ADDRESS: LISTING_POINT.ADDRESS,
} as const;
export type ListingPart = ValueOf<typeof LISTING_PART>;

// What a page of Explore has room for grows with what there is. All of these are guesses: look at them again after a month of real cities.

/** Below this a list needs no search, no kinds and no shelves, because all of it is in sight. It has room for other cities instead. */
export const EVENTS_FOR_TOOLS = 8;
/** Filters are worth their press from here on. */
export const EVENTS_FOR_FILTERS = 12;
/** Festivals stand by month from here on. Fewer are an ordinary list. */
export const FESTIVALS_FOR_MONTHS = 6;
/** A shorter shelf looks like a mistake. */
export const EVENTS_FOR_SHELF = 4;
/** From here on there is enough to choose from, and a shelf leaves out what has no poster, description or address. */
export const EVENTS_FOR_CHOICE = 50;
/** On one shelf, so that nobody fills it alone. */
export const MOST_OF_ORGANIZER = 2;
/** On "Elsewhere in India", or the largest city would be all there is to see. */
export const MOST_OF_CITY = 2;
/** A description that says what happens and who it is for. */
export const TELLING_DESCRIPTION = 100;
