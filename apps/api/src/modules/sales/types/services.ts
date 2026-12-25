import type { MoneyView, Receipt } from '@kataar/shared';

export type CurrencyTotal = MoneyView['totals'][number];

/** What one show did on one day in one currency: everything in the report is a sum of these. */
export type DailySales = Receipt & {
  day: string;
  eventId: string;
  tickets: number;
  refundedTickets: number;
  outsideMinor: number;
};

export type SalesFigures = Omit<DailySales, 'day' | 'eventId' | 'currency'>;
