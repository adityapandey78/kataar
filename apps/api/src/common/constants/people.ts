import { type ValueOf, valuesOf } from '@kataar/shared';

export const PERSON_KIND = {
  PERFORMER: 'performer',
  SPONSOR: 'sponsor',
} as const;
export type PersonKind = ValueOf<typeof PERSON_KIND>;
export const PERSON_KINDS = valuesOf(PERSON_KIND);
