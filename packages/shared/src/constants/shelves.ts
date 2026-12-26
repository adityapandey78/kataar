import { DAY_MS } from './durations.ts';
import { SHELF_NAME } from './explore.ts';

export const NEW_MS = 7 * DAY_MS;
/** Of `AFFORDABLE_MINOR`: 48,000 yen are no ₹480. */
export const AFFORDABLE_CURRENCY = 'INR';

/** What a small city shows in place of shelves of its own. */
export const ELSEWHERE = 'elsewhere';

/** Below `EVENTS_FOR_CHOICE` the others would only say again what the list below them says. */
export const SHELVES_OF_SMALL_CITY: readonly string[] = [
  SHELF_NAME.WEEKEND,
  SHELF_NAME.PICKED,
  SHELF_NAME.AFFORDABLE,
  SHELF_NAME.FOR_CHILDREN,
  SHELF_NAME.FRESH,
];
