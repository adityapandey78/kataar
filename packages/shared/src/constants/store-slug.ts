import type { ValueOf } from '../types/helpers.ts';

export const STORE_SLUG_PROBLEM = { INVALID: 'invalid', RESERVED: 'reserved' } as const;
export type StoreSlugProblem = ValueOf<typeof STORE_SLUG_PROBLEM>;
