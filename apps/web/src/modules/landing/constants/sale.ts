import type { ValueOf } from '@kataar/shared';

export const EXAMPLE_SEAT = {
  FREE: 'free',
  TAKEN: 'taken',
  YOURS: 'yours',
} as const;
export type ExampleSeat = ValueOf<typeof EXAMPLE_SEAT>;

export const EXAMPLE_SALE_STAGE = {
  CHOOSING: 'choosing',
  HELD: 'held',
  PAID: 'paid',
} as const;
export type ExampleSaleStage = ValueOf<typeof EXAMPLE_SALE_STAGE>;

/** What just happened, when it needs saying. */
export const EXAMPLE_SALE_NEWS = {
  TIME_RAN_OUT: 'lapsed',
  SOMEBODY_WAS_FASTER: 'beaten',
} as const;
export type ExampleSaleNews = ValueOf<typeof EXAMPLE_SALE_NEWS>;

export const EXAMPLE_SALE_ACTION = {
  TOGGLE_SEAT: 'toggle',
  HOLD: 'hold',
  PAY: 'pay',
  RELEASE: 'release',
  SECOND_PASSED: 'second',
  START_AGAIN: 'again',
  RIVAL_BUYS: 'rival',
} as const;
export type ExampleSaleActionType = ValueOf<typeof EXAMPLE_SALE_ACTION>;

export const VISITOR_SIDE = {
  BUYER: 'buyer',
  ORGANIZER: 'organizer',
} as const;
export type VisitorSide = ValueOf<typeof VISITOR_SIDE>;
