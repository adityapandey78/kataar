import { type ValueOf, valuesOf } from '@kataar/shared';

export const LIST_LAYOUT = {
  DAYS: 'days',
  WEEKENDS: 'weekends',
  MONTHS: 'months',
  POSTERS: 'posters',
  ROWS: 'rows',
} as const;
export type ListLayout = ValueOf<typeof LIST_LAYOUT>;

export const POSTER_GRID_CLASS =
  'grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-7 lg:gap-y-12';
export const ROW_GRID_CLASS = 'grid gap-x-7 gap-y-8 lg:grid-cols-2';

export const TITLE_PART = {
  WHAT: 'what',
  WHERE: 'where',
  WHEN: 'when',
} as const;
export type TitlePartName = ValueOf<typeof TITLE_PART>;

export const STROKE_ORIGIN = {
  FLOOR: 'floor',
  MIDDLE: 'middle',
  CEILING: 'ceiling',
  EDGE: 'edge',
} as const;
export type StrokeOrigin = ValueOf<typeof STROKE_ORIGIN>;

export const AUDIENCE = {
  ANYBODY: 'any',
  CHILDREN: 'made',
} as const;
export const AUDIENCES = valuesOf(AUDIENCE);

export const STRIP_DAY = { ON: 'on', WEEKEND: 'weekend', ORDINARY: 'day' } as const;
export type StripDay = ValueOf<typeof STRIP_DAY>;

/** What stands in front of an event in a list without posters. */
export const EVENT_LINE = { PRICE: 'price', DAY: 'day', DATE: 'date' } as const;
export type EventLine = ValueOf<typeof EVENT_LINE>;

export const LIST_ID = 'events';
