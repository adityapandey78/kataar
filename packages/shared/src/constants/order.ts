/** What became of an order: seats that were sold, or a payment that was taken. */
export const ORDER_STATUSES = [
  'sold',
  'refunding',
  'refunded',
  // Its event was cancelled, and Kataar had no money to send back: the tickets were free, or paid for at the box office.
  'cancelled',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** How an organizer's shows are listed. */
export const SHOW_LISTS = ['upcoming', 'draft', 'over'] as const;
export type ShowListName = (typeof SHOW_LISTS)[number];

/** An event is over this long after its end (`endOf`): events run late, and nobody should stand at the gate without a code. */
export const SHOW_OVER_AFTER_HOURS = 12;
