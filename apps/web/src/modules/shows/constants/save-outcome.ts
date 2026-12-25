import type { ValueOf } from '@kataar/shared';

/** What saving an event led to, said on the event's own page. */
export const SAVE_OUTCOME = {
  DRAFT: 'draft',
  CHANGED: 'changed',
  ON_SALE: 'on_sale',
  NOT_ON_SALE: 'not_on_sale',
} as const;
export type SaveOutcome = ValueOf<typeof SAVE_OUTCOME>;

/** The way on, by its words on the button. */
export const NEXT_STEP = {
  COPY_LINK: 'Copy link',
  CHANGE_DATE: 'Change the date',
  CHECK_EVENT: 'Check the event',
} as const;
export type NextStep = ValueOf<typeof NEXT_STEP>;
