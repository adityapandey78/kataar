export const EVENT_STATUSES = ['draft', 'on_sale', 'closed'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];
/** Stores never show drafts. */
export type PublicEventStatus = Exclude<EventStatus, 'draft'>;

export const SECTION_KINDS = ['reserved', 'general_admission'] as const;
export type SectionKind = (typeof SECTION_KINDS)[number];

export const STAGE_SHAPES = ['rectangle', 'ellipse'] as const;
export type StageShape = (typeof STAGE_SHAPES)[number];

/** Where an event stands. One each, and it follows from its type (`event-types.ts`); `other` for what does not say. In the order people see them. */
export const EVENT_CATEGORIES = [
  'music',
  'nightlife',
  'comedy',
  'theatre',
  'dance',
  'sports',
  'outdoors',
  'festival',
  'workshop',
  'food',
  'talk',
  'exhibition',
  'other',
] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

/** A night belongs to the day it began, until this hour of the next morning at the venue. */
export const NIGHT_ENDS_HOUR = 6;

export const DISCOVER_SORTS = ['soonest', 'price', 'new'] as const;
export type DiscoverSort = (typeof DISCOVER_SORTS)[number];

export const PLACES_LEFT = ['many', 'few', 'none'] as const;
export type PlacesLeft = (typeof PLACES_LEFT)[number];
/** From this share of the house down, what is left is few. */
export const FEW_LEFT = 0.1;

/**
 * What of a batch can still change once its event is on sale, from the least to the most.
 * - `nothing`: it is over, or it is the last one and on sale.
 * - `quantity_and_end`: buyers can have it now, or already do.
 * - `times`: only the door has sold it, or one behind it has to stay.
 * - `all`: nobody has any.
 */
export const BATCH_CHANGES = ['nothing', 'quantity_and_end', 'times', 'all'] as const;
export type BatchChange = (typeof BATCH_CHANGES)[number];

/** Whether buyers could already have this batch online, so its name, price and opening stay. */
export const hasOpenedOnline = (change: BatchChange): boolean =>
  change === 'nothing' || change === 'quantity_and_end';
