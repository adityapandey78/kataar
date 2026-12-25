import type { ValueOf } from '@kataar/shared';

/** What stands beside an event of an organizer, the most important first. */
export const SHOW_STATE = {
  DRAFT: 'draft',
  CANCELLED: 'cancelled',
  OVER: 'over',
  STARTED: 'started',
  CLOSED: 'closed',
  OPENS_LATER: 'opens_later',
  SOLD_OUT: 'sold_out',
  ALL_TAKEN: 'all_taken',
  NEARLY_GONE: 'nearly_gone',
  ON_SALE: 'on_sale',
} as const;
export type ShowState = ValueOf<typeof SHOW_STATE>;
