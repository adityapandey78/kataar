/** How somebody paid the organizer directly. Kataar takes no fee from it, and has no part in giving it back. */
export const PAID_BY = ['cash', 'upi', 'card', 'free'] as const;
export type PaidBy = (typeof PAID_BY)[number];
export const MAX_BUYER_NAME = 100;
