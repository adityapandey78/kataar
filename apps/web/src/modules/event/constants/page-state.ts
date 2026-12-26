import type { ValueOf } from '@kataar/shared';

export const PAGE_STATE = {
  CANCELLED: 'cancelled',
  ENDED: 'ended',
  STOPPED: 'stopped',
  CLOSED: 'closed',
  SOLD_OUT: 'sold_out',
  ON_SALE: 'on_sale',
} as const;
export type PageState = ValueOf<typeof PAGE_STATE>;
