import { type ValueOf, valuesOf } from '@kataar/shared';

/** How a list is laid out. */
export const LIST_LAYOUT = {
  DAYS: 'days',
  WEEKENDS: 'weekends',
  MONTHS: 'months',
  POSTERS: 'posters',
  ROWS: 'rows',
} as const;
export type ListLayout = ValueOf<typeof LIST_LAYOUT>;

/** The parts of a title. */
export const TITLE_PART = {
  WHAT: 'what',
  WHERE: 'where',
  WHEN: 'when',
} as const;
export type TitlePartName = ValueOf<typeof TITLE_PART>;

/** From which height of the field a stroke grows. */
export const STROKE_FOOT = {
  FLOOR: 'floor',
  MIDDLE: 'middle',
  CEILING: 'ceiling',
  EDGE: 'edge',
} as const;
export type StrokeFoot = ValueOf<typeof STROKE_FOOT>;

/** Who an event should be for. */
export const AUDIENCE = {
  ANYBODY: 'any',
  CHILDREN: 'made',
} as const;
export type Audience = ValueOf<typeof AUDIENCE>;
export const AUDIENCES = valuesOf(AUDIENCE);

/** What a day is on the strip of a month. */
export const STRIP_DAY = { ON: 'on', WEEKEND: 'weekend', ORDINARY: 'day' } as const;
export type StripDay = ValueOf<typeof STRIP_DAY>;
