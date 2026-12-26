import type { ValueOf } from '@kataar/shared';

export const SALES_END = {
  AT_START: 'start',
  AT_END: 'end',
  AT_SET_TIME: 'set',
} as const;
export type SalesEnd = ValueOf<typeof SALES_END>;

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

export const YES_NO = {
  YES: 'yes',
  NO: 'no',
} as const;

/** A form keeps the day and the time of each in two fields, as in `opensDate` and `opensTime`. */
export const FORM_MOMENT = {
  OPENS: 'opens',
  ENDS: 'ends',
  SALES_END: 'salesEnd',
} as const;
export type FormMoment = ValueOf<typeof FORM_MOMENT>;

export const MAP_GESTURE = {
  MOVE: 'move',
  TURN: 'turn',
  LOOK: 'look',
} as const;

const PERSON_WORD = { PERFORMER: 'performer', SPONSOR: 'sponsor' } as const;
export type PersonWord = ValueOf<typeof PERSON_WORD>;

export const LISTING_CHECK = { DONE: 'done', MISSING: 'missing' } as const;

export const NEW_VENUE_FIELD = 'new-venue';
/** Stands for every field of a form, once somebody has tried to save it. */
export const ALL_FIELDS = 'all';
