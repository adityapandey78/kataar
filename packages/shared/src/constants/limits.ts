// How long and how many. The API refuses more, and the forms say so before anything is sent.

export const MAX_EVENT_NAME = 160;
export const MAX_EVENT_DESCRIPTION = 2_000;
/** House rules: what may come in, what happens when it rains. */
export const MAX_TERMS = 4_000;
export const MIN_AGE = 1;
export const MAX_AGE = 99;
export const MAX_LANGUAGES = 5;
/** Things that are included, or that people should bring. */
export const MAX_THINGS = 20;
export const MAX_THING = 80;
/** Weekdays, hours and closed days, in the organizer's own words. */
export const MAX_OPENING_HOURS = 200;
/** What an organizer calls an event when none of our types fits. */
export const MAX_SUGGESTED_TYPE = 40;
/** From the start of an event to its end. The organizer's money waits that long. */
export const MAX_EVENT_DAYS = 366;
/** Of the dates of a series that are still to come. More than a year of Saturdays, or two weeks of a play every afternoon and evening. */
export const MAX_SERIES_DATES = 60;

/** An event that is on sale moves to an earlier time only when its buyers have so long to hear of it. A later one can still be told tonight. */
export const MOVE_NOTICE_HOURS = 24;
/** Each move writes to every buyer. */
export const MAX_MOVES_A_DAY = 3;
/** Who is on stage, and who pays for it. */
export const MAX_PERFORMERS = 30;
export const MAX_SPONSORS = 12;
/** Of a sponsor too. */
export const MAX_PERFORMER_NAME = 80;
/** "Tabla", or "Associate partner" for a sponsor. */
export const MAX_PERFORMER_ROLE = 80;
export const MAX_WEB_ADDRESS = 300;
export const MAX_TICKET_NAME = 80;
export const MAX_TICKET_TYPES = 50;
export const MAX_TICKETS_PER_HOLD = 50;
/** Of one ticket type. */
export const MAX_BATCHES = 10;

export const MAX_VENUE_NAME = 120;
export const MAX_CITY = 80;
export const MAX_ADDRESS = 300;
export const MAX_GATES = 40;
export const MAX_GATE_NAME = 40;
export const MAX_GATE_NOTE = 120;
export const MAX_SECTION_NAME = 80;
export const MAX_SECTIONS = 100;
export const MAX_SEATS_PER_ROW = 200;
export const MAX_VENUE_CAPACITY = 200_000;
/** How far from the middle something may stand on a map, in seats. */
export const MAP_EDGE = 5_000;
export const MAX_STAGE_LABEL = 40;

export const MAX_LEGAL_NAME = 160;
export const MAX_PHONE = 20;

export const MAX_SEARCH = 80;
export const MAX_API_KEY_NAME = 64;

/** What one person can keep for later, counting only what is not over. */
export const MAX_SAVED_EVENTS = 100;
/** Sold out events one person can wait for at once. */
export const MAX_TICKET_WAITS = 20;
/** An organizer reads how many wait for places in steps of so many, so that no number points at one person. */
export const WAITING_STEP = 5;
