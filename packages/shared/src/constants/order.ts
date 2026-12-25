import { valuesOf } from '../helpers/values-of.ts';
import type { ValueOf } from '../types/helpers.ts';

/** What became of an order: seats that were sold, or a payment that was taken. */
export const ORDER_STATUS = {
  SOLD: 'sold',
  REFUNDING: 'refunding',
  REFUNDED: 'refunded',
  // Its event was cancelled, and Kataar had no money to send back: the tickets were free, or paid for at the box office.
  CANCELLED: 'cancelled',
} as const;
export type OrderStatus = ValueOf<typeof ORDER_STATUS>;
export const ORDER_STATUSES = valuesOf(ORDER_STATUS);

/** How an organizer's shows are listed. */
export const SHOW_LIST = { UPCOMING: 'upcoming', DRAFT: 'draft', OVER: 'over' } as const;
export type ShowListName = ValueOf<typeof SHOW_LIST>;
export const SHOW_LISTS = valuesOf(SHOW_LIST);

/** How long buyers can give their tickets back for all of their money after an event was given another date. It ends earlier when the event starts earlier. */
export const RETURN_DAYS = 7;

/** An event is over this long after its end (`endOf`): events run late, and nobody should stand at the gate without a code. */
export const SHOW_OVER_AFTER_HOURS = 12;
