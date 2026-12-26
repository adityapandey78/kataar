import type * as shared from '@kataar/shared';

export type { Placement, SeatMap, SeatMapRow, Stage } from '@kataar/shared';
export type ListedEvent = shared.Json<shared.ListedEvent>;
export type EventSummary = shared.Json<shared.EventSummary>;
export type EventSection = shared.EventSection;
export type EventDetails = shared.Json<shared.EventDetails>;
export type SeriesDates = shared.Json<shared.SeriesDates>;
export type TicketLine = Pick<shared.TicketView, 'section' | 'seat'>;
