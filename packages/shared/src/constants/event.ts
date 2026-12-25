import { valuesOf } from '../helpers/values-of.ts';
import type { ValueOf } from '../types/helpers.ts';

export const EVENT_STATUS = { DRAFT: 'draft', ON_SALE: 'on_sale', CLOSED: 'closed' } as const;
export type EventStatus = ValueOf<typeof EVENT_STATUS>;
export const EVENT_STATUSES = valuesOf(EVENT_STATUS);
/** Stores never show drafts. */
export type PublicEventStatus = Exclude<EventStatus, typeof EVENT_STATUS.DRAFT>;

export const SECTION_KIND = {
  RESERVED: 'reserved',
  GENERAL_ADMISSION: 'general_admission',
} as const;
export type SectionKind = ValueOf<typeof SECTION_KIND>;
export const SECTION_KINDS = valuesOf(SECTION_KIND);

export const STAGE_SHAPE = { RECTANGLE: 'rectangle', ELLIPSE: 'ellipse' } as const;
export type StageShape = ValueOf<typeof STAGE_SHAPE>;
export const STAGE_SHAPES = valuesOf(STAGE_SHAPE);

/** Where an event stands. One each, and it follows from its type (`event-types.ts`); `other` for what does not say. In the order people see them. */
export const EVENT_CATEGORY = {
  MUSIC: 'music',
  NIGHTLIFE: 'nightlife',
  COMEDY: 'comedy',
  THEATRE: 'theatre',
  DANCE: 'dance',
  SPORTS: 'sports',
  OUTDOORS: 'outdoors',
  FESTIVAL: 'festival',
  WORKSHOP: 'workshop',
  FOOD: 'food',
  TALK: 'talk',
  EXHIBITION: 'exhibition',
  OTHER: 'other',
} as const;
export type EventCategory = ValueOf<typeof EVENT_CATEGORY>;
export const EVENT_CATEGORIES = valuesOf(EVENT_CATEGORY);

/** A night belongs to the day it began, until this hour of the next morning at the venue. */
export const NIGHT_ENDS_HOUR = 6;

export const DISCOVER_SORT = { SOONEST: 'soonest', PRICE: 'price', NEW: 'new' } as const;
export type DiscoverSort = ValueOf<typeof DISCOVER_SORT>;
export const DISCOVER_SORTS = valuesOf(DISCOVER_SORT);

export const PLACES_LEFT = { MANY: 'many', FEW: 'few', NONE: 'none' } as const;
export type PlacesLeft = ValueOf<typeof PLACES_LEFT>;
export const PLACES_LEFT_OPTIONS = valuesOf(PLACES_LEFT);
/** From this share of the house down, what is left is few. */
export const FEW_LEFT = 0.1;

/**
 * What of a batch can still change once its event is on sale, from the least to the most.
 * - `nothing`: it is over, or it is the last one and on sale.
 * - `quantity_and_end`: buyers can have it now, or already do.
 * - `times`: only the door has sold it, or one behind it has to stay.
 * - `all`: nobody has any.
 */
export const BATCH_CHANGE = {
  NOTHING: 'nothing',
  QUANTITY_AND_END: 'quantity_and_end',
  TIMES: 'times',
  ALL: 'all',
} as const;
export type BatchChange = ValueOf<typeof BATCH_CHANGE>;
export const BATCH_CHANGES = valuesOf(BATCH_CHANGE);

/** Whether buyers could already have this batch online, so its name, price and opening stay. */
export const hasOpenedOnline = (change: BatchChange): boolean =>
  change === BATCH_CHANGE.NOTHING || change === BATCH_CHANGE.QUANTITY_AND_END;
