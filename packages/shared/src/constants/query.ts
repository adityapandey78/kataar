import { valuesOf } from '../helpers/values-of.ts';
import type { ValueOf } from '../types/helpers.ts';

/** Yes and no in the address of a request. */
export const QUERY_FLAG = { TRUE: 'true', FALSE: 'false' } as const;
export type QueryFlag = ValueOf<typeof QUERY_FLAG>;
export const QUERY_FLAGS = valuesOf(QUERY_FLAG);

/** Which dates of a series a change is about. Left out: only the one date. */
export const DATE_SCOPE = { ALL_COMING: 'coming' } as const;
export type DateScope = ValueOf<typeof DATE_SCOPE>;
export const DATE_SCOPES = valuesOf(DATE_SCOPE);

/** What stands in one row of a list of events. */
export const GROUP_EVENTS_BY = { SERIES: 'series' } as const;
export type GroupEventsBy = ValueOf<typeof GROUP_EVENTS_BY>;
export const EVENT_GROUPINGS = valuesOf(GROUP_EVENTS_BY);
