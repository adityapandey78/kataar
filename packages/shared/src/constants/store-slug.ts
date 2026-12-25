import type { ValueOf } from '../helpers/values-of.ts';

/** Why a word cannot be the address of a store. */
export const STORE_SLUG_PROBLEM = { INVALID: 'invalid', RESERVED: 'reserved' } as const;
export type StoreSlugProblem = ValueOf<typeof STORE_SLUG_PROBLEM>;
