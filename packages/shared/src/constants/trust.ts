/** Where an event stands with Explore. `off`: its organizer does not want it there. `taken_off`: Kataar does not. */
export const EXPLORE_STATES = ['shown', 'waiting', 'not_yet', 'off', 'taken_off'] as const;
export type ExploreState = (typeof EXPLORE_STATES)[number];

/** What somebody can say is wrong with an event, in the order they are asked. */
export const REPORT_REASONS = [
  'not_real',
  'wrong_details',
  'my_work',
  'not_allowed',
  'wrong_category',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const MAX_REPORT_DETAILS = 2_000;
