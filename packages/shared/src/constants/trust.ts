import { valuesOf } from '../helpers/values-of.ts';
import type { ValueOf } from '../types/helpers.ts';

/** Where an event stands with Explore. `off`: its organizer does not want it there. `taken_off`: Kataar does not. */
export const EXPLORE_STATE = {
  SHOWN: 'shown',
  WAITING: 'waiting',
  NOT_YET: 'not_yet',
  OFF: 'off',
  TAKEN_OFF: 'taken_off',
} as const;
export type ExploreState = ValueOf<typeof EXPLORE_STATE>;
export const EXPLORE_STATES = valuesOf(EXPLORE_STATE);

/** What somebody can say is wrong with an event, in the order they are asked. */
export const REPORT_REASON = {
  NOT_REAL: 'not_real',
  WRONG_DETAILS: 'wrong_details',
  MY_WORK: 'my_work',
  NOT_ALLOWED: 'not_allowed',
  WRONG_CATEGORY: 'wrong_category',
} as const;
export type ReportReason = ValueOf<typeof REPORT_REASON>;
export const REPORT_REASONS = valuesOf(REPORT_REASON);

export const MAX_REPORT_DETAILS = 2_000;
