import { ORDER_STATUS, type ValueOf } from '@kataar/shared';

/** What the list of orders can be narrowed to. A refused refund is still on its way, but it needs a person. */
export const ORDER_FILTER = { ...ORDER_STATUS, REFUND_REFUSED: 'refused' } as const;
export type OrderFilter = ValueOf<typeof ORDER_FILTER>;
