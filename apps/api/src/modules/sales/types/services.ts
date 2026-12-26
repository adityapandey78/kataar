import type { MoneyView, Receipt } from '@kataar/shared';

export type CurrencyTotal = MoneyView['totals'][number];

export type DailySales = Receipt & {
  day: string;
  eventId: string;
  tickets: number;
  refundedTickets: number;
  outsideMinor: number;
};

export type SalesFigures = Omit<DailySales, 'day' | 'eventId' | 'currency'>;
