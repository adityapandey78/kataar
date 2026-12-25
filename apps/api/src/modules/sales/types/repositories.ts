import type { SQL } from 'drizzle-orm';
import type { OrderRow, OrderView } from '@kataar/shared';

export type FoundOrder = OrderRow &
  Pick<OrderView, 'checkoutId' | 'venue'> & { providerPaymentId: string | null };

export interface OrderSearch {
  eventId?: string | undefined;
  /** Placed at this moment or later. */
  from?: Date | undefined;
  /** Placed before this moment. */
  to?: Date | undefined;
  /** Only orders older than this one. */
  before?: string | undefined;
  /** Anything else, about the order and what belongs to it. */
  where?: SQL | undefined;
  limit: number;
}

export interface ShowListQuery {
  condition: SQL | undefined;
  /** Of the page before. */
  afterCursor: SQL | undefined;
  orderBy: SQL[];
  /** The date that stands for its series comes first. */
  nearestFirst: SQL[];
}
