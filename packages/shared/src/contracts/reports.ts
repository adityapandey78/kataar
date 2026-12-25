import type { Receipt } from './sales.ts';

/** What one day brought in one currency. A sale counts on the day it was made, a refund on the day it was given. */
export interface SalesDay {
  /** YYYY-MM-DD in India. */
  day: string;
  currency: string;
  /** Sold that day, also those refunded since. */
  tickets: number;
  salesMinor: number;
  refundedMinor: number;
}

export interface SalesReport {
  /** False until the organization has sold its first ticket. */
  everSold: boolean;
  /** Free and box office ones included. */
  tickets: number;
  /** How many of those have been cancelled since, on whatever day: refunded, or free and from the box office when the event was called off. */
  refundedTickets: number;
  /** One per currency; never added together. */
  totals: (Receipt & {
    /** Bookings confirmed without a payment through Kataar. Not part of the receipt. */
    outsideMinor: number;
  })[];
  /** Oldest first. Days without a sale or a refund are left out. */
  days: SalesDay[];
  /** Most tickets first. */
  shows: (Receipt & {
    tickets: number;
    event: { id: string; name: string; startsAt: Date; timezone: string };
  })[];
}
