import type { ReactNode } from 'react';
import type { MyShow } from '@/common/types/helpers';
import type { WishedEvents } from '@/common/types/services';
import type { CurrentCode } from '@/modules/tickets/types/hooks';
import type { Ticket } from '@/modules/tickets/types/tickets';

export interface EventTicketsProps {
  storeSlug: string;
  storeName?: string;
  /** All of one event. */
  tickets: Ticket[];
  now: number;
  isPast?: boolean;
  as?: 'h2' | 'h3';
  onReturned(): Promise<unknown>;
}

export type MovedNoticeProps = Pick<
  EventTicketsProps,
  'storeSlug' | 'tickets' | 'now' | 'onReturned'
>;

export interface ShowListProps {
  shows: MyShow[];
  now: number;
  onReturned(): Promise<unknown>;
}

export interface StoreTicketsScreenProps {
  storeSlug: string;
  tickets: Ticket[];
  now: number;
  reloadError: ReactNode;
  onReturned(): Promise<unknown>;
}

export interface TicketScreenProps {
  storeSlug: string;
  ticket: Ticket;
  /** All tickets of the same order, this one too. */
  orderTickets: Ticket[];
  now: number;
  isOver: boolean;
  code: CurrentCode;
  onReturned(): Promise<unknown>;
}

export type WishedEvent = WishedEvents['events'][number];
