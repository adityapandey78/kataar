import type { ValueOf } from '../types/helpers.ts';

export const SIDE = { BUYER: 'buyer', ORGANIZER: 'organizer' } as const;
export type Side = ValueOf<typeof SIDE>;

/** Whose eyes the visitor looks through. */
export const SIDE_COOKIE = 'kataar-demo-side';
/** All that a visitor did. It lives in their browser, so there is no database. */
export const VISIT_COOKIE = 'kataar-demo';
export const COOKIE_SECONDS = 7 * 24 * 60 * 60;

export const NEEDS_SERVER =
  'That needs a real server, and ours are still in the queue. Nothing has changed.';
export const DEMO_ERROR = {
  NEEDS_SERVER: 'demo.needs_server',
  NOT_FOUND: 'demo.not_found',
  SIGNED_OUT: 'demo.signed_out',
} as const;

/** The first part of an id that is made up. */
export const MADE_UP = {
  HOLD: 'd0000001',
  CHECKOUT: 'd0000002',
  BOOKING: 'd0000003',
  TICKET: 'd0000004',
  SEAT: 'd0000005',
  REFUND: 'd0000006',
} as const;
export type MadeUp = ValueOf<typeof MADE_UP>;

/** As long as in the API. */
export const HOLD_SECONDS = 8 * 60;
/** The store that Meera runs. */
export const HER_STORE = 'rang-bhavan';
