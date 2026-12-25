import type { ValueOf } from '@kataar/shared';

/** Who is calling the API. */
export const PRINCIPAL_KIND = {
  USER: 'user',
  API_KEY: 'api_key',
  /** Someone buying from this organization's store. Not a member of it: sees and changes only their own purchases. */
  BUYER: 'buyer',
} as const;
export type PrincipalKind = ValueOf<typeof PRINCIPAL_KIND>;
