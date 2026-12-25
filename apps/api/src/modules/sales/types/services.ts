import type { SQL } from 'drizzle-orm';
import type { MoneyView, OrderRow, OrderView, Receipt } from '@kataar/shared';

export type Total = MoneyView['totals'][number];

export type FoundOrder = OrderRow &
  Pick<OrderView, 'checkoutId' | 'venue'> & { providerPaymentId: string | null };

export interface Wanted {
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

/** What one show did on one day in one currency: everything in the report is a sum of these. */
export type Part = Receipt & {
  day: string;
  eventId: string;
  tickets: number;
  refundedTickets: number;
  outsideMinor: number;
};

export type Counts = Omit<Part, 'day' | 'eventId' | 'currency'>;

export interface List {
  which: SQL | undefined;
  /** Of the page before. */
  after: SQL | undefined;
  orderBy: SQL[];
  /** The date that stands for its series comes first. */
  nearest: SQL[];
}
