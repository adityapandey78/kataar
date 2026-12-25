/** Whether somebody at Kataar has looked at an organizer. Explore shows nobody before that; their own link sells at once. */
export const ORGANIZER_CHECK_STATES = ['waiting', 'approved', 'not_yet'] as const;
export type OrganizerCheckState = (typeof ORGANIZER_CHECK_STATES)[number];

/** How a report ended. */
export const REPORT_ANSWERS = [
  'corrected',
  'off_explore',
  'stopped',
  'nothing_found',
  'not_ours',
] as const;
export type ReportAnswer = (typeof REPORT_ANSWERS)[number];

/** Why Kataar decided something about an organizer or an event. They read it as it is written. */
export const MAX_RULING_REASON = 500;
