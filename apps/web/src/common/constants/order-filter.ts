import { ORDER_STATUS } from '@kataar/shared';

export const ORDER_FILTER = { ...ORDER_STATUS, REFUND_REFUSED: 'refused' } as const;
