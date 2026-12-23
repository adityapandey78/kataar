import type * as shared from '@kataar/shared';

// What the API's store routes answer, as JSON. Shared by several modules; what only one reads is in its own types.ts.

export type { Placement, SeatMap, SeatMapRow, Stage } from '@kataar/shared';
/** With its cheapest price, as a store lists it. */
export type ListedEvent = shared.Json<shared.ListedEvent>;
export type EventSummary = shared.Json<shared.EventSummary>;
export type EventSection = shared.EventSection;
export type EventDetails = shared.Json<shared.EventDetails>;
export type TicketLine = Pick<shared.TicketView, 'section' | 'seat'>;
