import type { ReactNode } from 'react';
import type { WishedEvents as Answer } from '@/common/types/services';
import type { Ticket } from '@/modules/tickets/types/tickets';

export interface MovedNoticeProps {
  storeSlug: string;
  /** Of one event. */
  tickets: Ticket[];
  now: number;
  onReturned(): Promise<unknown>;
}

export interface TicketsScreenProps {
  storeSlug: string;
  tickets: Ticket[];
  now: number;
  /** Said above them when they could not be asked for again. */
  outdated?: ReactNode;
  onReturned(): Promise<unknown>;
}

export type Wished = Answer['events'][number];
