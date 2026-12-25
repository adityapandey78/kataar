import type { ValueOf } from '@kataar/shared';

export const SEAT_STATE = {
  FREE: 'free',
  TAKEN: 'taken',
  YOURS: 'yours',
} as const;
export type SeatState = ValueOf<typeof SEAT_STATE>;

/** What a press on the map does there. */
export const MAP_PRESS = {
  NOTHING: 'nothing',
  ZOOM_IN: 'closer',
  OPEN_SECTION: 'list',
  PICK: 'pick',
  EXPLAIN: 'explain',
} as const;
export type MapPress = ValueOf<typeof MAP_PRESS>;

export const MAP_STATUS = {
  LOADING: 'loading',
  READY: 'ready',
  FAILED: 'failed',
} as const;
export type MapStatus = ValueOf<typeof MAP_STATUS>;

/** Where tickets were picked before this page. */
export const PICKED_BEFORE = {
  ON_OTHER_DATE: 'date',
  BEFORE_SIGN_IN: 'sign-in',
} as const;
export type PickedBefore = ValueOf<typeof PICKED_BEFORE>;

/** One letter for each seat, so that a row nobody changed compares equal and is not drawn again. */
export const SEAT_LETTER = { SELECTED: 's', FREE: 'f', TAKEN: 't' } as const;
export type SeatLetter = ValueOf<typeof SEAT_LETTER>;
