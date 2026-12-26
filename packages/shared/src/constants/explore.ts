import type { ValueOf } from '../types/helpers.ts';
import { LISTING_POINT } from './listing.ts';

/** Nothing reaches "picked" by itself. */
export const SHELF_NAME = {
  WEEKEND: 'weekend',
  PICKED: 'picked',
  AFFORDABLE: 'affordable',
  FOR_CHILDREN: 'for_children',
  NEXT_WEEKEND: 'next_weekend',
  FRESH: 'fresh',
  FESTIVALS: 'festivals',
  OUTDOORS: 'outdoors',
  IN_LANGUAGE: 'in_language',
} as const;
export type ShelfName = ValueOf<typeof SHELF_NAME>;

export const SHELF_MISS = {
  FEW_EVENTS: 'few_events',
  SOLD_OUT: 'sold_out',
  MISSING: 'missing',
  /** One organizer has two places at most, and these have them. */
  YOURS: 'yours',
  FULL: 'full',
  SHORT: 'short',
} as const;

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
/** "Under ₹500", with the booking fee in it. */
export const AFFORDABLE_MINOR = 50_000;
/** On one shelf, so that nobody fills it alone. */
export const MOST_OF_ORGANIZER = 2;
/** On a shelf for all of India, or the largest city would be all there is to see. */
export const MOST_OF_CITY = 2;
/** A description that says what happens and who it is for. */
export const TELLING_DESCRIPTION = 100;
