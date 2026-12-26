import type { Json, MyTickets, SeatMapRow } from '@kataar/shared';
import type { DemoEvent } from './explore.ts';
import type { DemoOrder } from './visit.ts';

/** An order beside its event, with everything moved to today. */
export interface PlacedOrder {
  order: DemoOrder;
  event: DemoEvent;
}

/** One ticket of an order, before anybody has a picture of it. */
export interface OrderLine {
  section: DemoEvent['details']['sections'][number];
  seat: { row: string; number: number } | null;
}

export interface SectionRows {
  id: string;
  rows: SeatMapRow[];
}

export type Ticket = Json<MyTickets>['tickets'][number];
