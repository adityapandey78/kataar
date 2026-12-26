import type { ValueOf } from '@kataar/shared';

export const SAVE_OUTCOME = {
  DRAFT: 'draft',
  CHANGED: 'changed',
  ON_SALE: 'on_sale',
  NOT_ON_SALE: 'not_on_sale',
} as const;

export const NEXT_STEP = {
  COPY_LINK: 'Copy link',
  CHANGE_DATE: 'Change the date',
  CHECK_EVENT: 'Check the event',
} as const;
export type NextStep = ValueOf<typeof NEXT_STEP>;
