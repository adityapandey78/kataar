// How long and how many. The API refuses more, and the forms say so before anything is sent.

export const MAX_EVENT_NAME = 160;
export const MAX_EVENT_DESCRIPTION = 2_000;
/** What an organizer calls an event when none of our types fits. */
export const MAX_SUGGESTED_TYPE = 40;
/** From the start of an event to its end. The organizer's money waits that long. */
export const MAX_EVENT_DAYS = 366;
export const MAX_TICKET_NAME = 80;
export const MAX_TICKET_TYPES = 50;
export const MAX_TICKETS_PER_HOLD = 50;

export const MAX_VENUE_NAME = 120;
export const MAX_CITY = 80;
export const MAX_SECTION_NAME = 80;
export const MAX_SECTIONS = 100;
export const MAX_SEATS_PER_ROW = 200;
export const MAX_VENUE_CAPACITY = 200_000;
/** How far from the middle something may stand on a map, in seats. */
export const MAP_EDGE = 5_000;
export const MAX_STAGE_LABEL = 40;

export const MAX_SEARCH = 80;
export const MAX_API_KEY_NAME = 64;
