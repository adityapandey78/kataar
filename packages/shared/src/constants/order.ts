/** What became of an order: seats that were sold, or a payment that was taken. */
export const ORDER_STATUSES = ['sold', 'refunding', 'refunded'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** How an organizer's shows are listed. */
export const SHOW_LISTS = ['upcoming', 'draft', 'over'] as const;
export type ShowListName = (typeof SHOW_LISTS)[number];

/** An event is over this long after its end (`endOf`): events run late, and nobody should stand at the gate without a code. */
export const SHOW_OVER_AFTER_HOURS = 12;
