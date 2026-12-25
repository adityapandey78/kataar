import { type ValueOf, valuesOf } from '@kataar/shared';

/** Who stands beside an event on its page. */
export const PERSON_KIND = {
  PERFORMER: 'performer',
  SPONSOR: 'sponsor',
} as const;
export type PersonKind = ValueOf<typeof PERSON_KIND>;
export const PERSON_KINDS = valuesOf(PERSON_KIND);
