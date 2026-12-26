import { type ValueOf, valuesOf } from '@kataar/shared';

export const STEP = {
  DETAILS: 'details',
  VENUE: 'venue',
  TICKETS: 'tickets',
  REVIEW: 'review',
} as const;
export type Step = ValueOf<typeof STEP>;
export const STEPS = valuesOf(STEP);
