import { valuesOf } from '../helpers/values-of.ts';
import type { ValueOf } from '../types/helpers.ts';

/** How somebody paid the organizer directly. Kataar takes no fee from it, and has no part in giving it back. */
export const PAID_BY = { CASH: 'cash', UPI: 'upi', CARD: 'card', FREE: 'free' } as const;
export type PaidBy = ValueOf<typeof PAID_BY>;
export const PAID_BY_OPTIONS = valuesOf(PAID_BY);
export const MAX_BUYER_NAME = 100;
