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
  before?: string | undefined;
  where?: SQL | undefined;
  limit: number;
}

export interface ShowListQuery {
  condition: SQL | undefined;
  afterCursor: SQL | undefined;
  orderBy: SQL[];
  nearestFirst: SQL[];
}
