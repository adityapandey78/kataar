import { type ValueOf, valuesOf } from '@kataar/shared';

/** Whether somebody at Kataar has looked at an organizer. Explore shows nobody before that; their own link sells at once. */
export const ORGANIZER_CHECK_STATE = {
  WAITING: 'waiting',
  APPROVED: 'approved',
  NOT_YET: 'not_yet',
} as const;
export type OrganizerCheckState = ValueOf<typeof ORGANIZER_CHECK_STATE>;
export const ORGANIZER_CHECK_STATES = valuesOf(ORGANIZER_CHECK_STATE);

/** How a report ended. */
export const REPORT_ANSWER = {
  CORRECTED: 'corrected',
  OFF_EXPLORE: 'off_explore',
  STOPPED: 'stopped',
  NOTHING_FOUND: 'nothing_found',
  NOT_OURS: 'not_ours',
} as const;
export type ReportAnswer = ValueOf<typeof REPORT_ANSWER>;
export const REPORT_ANSWERS = valuesOf(REPORT_ANSWER);

/** Why Kataar decided something about an organizer or an event. They read it as it is written. */
export const MAX_RULING_REASON = 500;
