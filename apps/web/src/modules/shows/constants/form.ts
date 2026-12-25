import { type ValueOf, valuesOf } from '@kataar/shared';

/** When online sales end. */
export const SALES_END = {
  AT_START: 'start',
  AT_END: 'end',
  AT_SET_TIME: 'set',
} as const;
export type SalesEnd = ValueOf<typeof SALES_END>;

/** One date, several days on one ticket, or several dates with a ticket for each. */
export const TIMES_SHAPE = {
  ONE_DATE: 'one',
  SEVERAL_DAYS: 'days',
  SERIES: 'series',
} as const;
export type TimesShape = ValueOf<typeof TIMES_SHAPE>;

export const PEOPLE_LIST = {
  PERFORMERS: 'performers',
  SPONSORS: 'sponsors',
} as const;
export type PeopleList = ValueOf<typeof PEOPLE_LIST>;
export const PEOPLE_LISTS = valuesOf(PEOPLE_LIST);

export const YES_NO = {
  YES: 'yes',
  NO: 'no',
} as const;
export type YesNo = ValueOf<typeof YES_NO>;
export const YES_NO_OPTIONS = valuesOf(YES_NO);

/** Which moment of a batch a field is about. */
export const BATCH_MOMENT = {
  OPENS: 'opens',
  ENDS: 'ends',
} as const;
export type BatchMoment = ValueOf<typeof BATCH_MOMENT>;

/** What a pointer does on the map of a venue. */
export const MAP_GESTURE = {
  MOVE: 'move',
  TURN: 'turn',
  LOOK: 'look',
} as const;
export type MapGesture = ValueOf<typeof MAP_GESTURE>;

export const PERSON_WORD = { PERFORMER: 'performer', SPONSOR: 'sponsor' } as const;
export type PersonWord = ValueOf<typeof PERSON_WORD>;

export const LISTING_CHECK = { DONE: 'done', MISSING: 'missing' } as const;

/** Stands for the whole form of a new venue among the fields somebody has left. */
export const NEW_VENUE_FIELD = 'new-venue';
