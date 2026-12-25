import { type ValueOf, valuesOf } from '@kataar/shared';

export const SEAT_STATUS = { AVAILABLE: 'available', HELD: 'held', SOLD: 'sold' } as const;
export type SeatStatus = ValueOf<typeof SEAT_STATUS>;
export const SEAT_STATUSES = valuesOf(SEAT_STATUS);
