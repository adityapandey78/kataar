import type { Language } from '../constants/languages.ts';
import type { PaidBy } from '../constants/box-office.ts';
import type { RefundReason, RefundStatus } from '../constants/checkout.ts';
import type { BatchChange, EventCategory, EventStatus, SectionKind } from '../constants/event.ts';
import type { EventType } from '../constants/event-types.ts';
import type { OrderStatus } from '../constants/order.ts';
import type { PaymentProviderName } from '../constants/payments.ts';
import type { ExploreStanding } from './catalog.ts';
import type { Picture } from './media.ts';
import type { EventPeople } from './people.ts';
import type { Visit } from './visit.ts';
import type { SaleBatch } from './store.ts';

// What the organizer app shows about shows, orders and money. Amounts are in the currency's smallest unit.

/** Places in tickets. `held` counts only holds that can still be paid for, so the three always add up to `capacity`. */
export interface Places {
  capacity: number;
  sold: number;
  held: number;
  available: number;
}

export interface ShowRow extends Places {
  id: string;
  name: string;
  /** Null: we draw one. */
  poster: Picture | null;
  startsAt: Date;
  /** Null: it does not say. */
  endsAt: Date | null;
  /** Null: it has only one date. */
  seriesId: string | null;
  /** One ticket for all dates of the series. */
  isPass: boolean;
  /** So many dates this row stands for: the numbers are of all of them, and the rest is of this one. */
  dates: number;
  status: EventStatus;
  publishedAt: Date | null;
  /** Null: as soon as it was published. */
  salesOpenAt: Date | null;
  /** Of online sales. Null: when it starts. */
  salesEndAt: Date | null;
  waitingRoom: boolean;
  /** Why Kataar has stopped its sales. Null: we have not. */
  stoppedBecause: string | null;
  /** When it was called off, for good. It is `closed` too. Null: it goes ahead. */
  cancelledAt: Date | null;
  explore: ExploreStanding;
  venue: { name: string; timezone: string };
  soldLastHour: number;
  /** Every booking that still stands, box office included. Null for someone who may not see orders. */
  sales: { grossMinor: number; currency: string } | null;
}

export interface ShowList {
  now: Date;
  shows: ShowRow[];
  nextCursor: string | null;
}

/** Every event that was published: what is coming first, soonest first, then what is over, latest first. */
export interface ShowNames {
  shows: { id: string; name: string; startsAt: Date; timezone: string }[];
}

/** All dates of an event, and its passes, by when they start. */
export type ShowDates = Pick<ShowList, 'now' | 'shows'>;

export interface SectionSales extends Places {
  id: string;
  name: string;
  kind: SectionKind;
  ticketType: string;
  priceMinor: number;
  currency: string;
}

/** What one batch has sold. A refunded ticket stays one of its batch, because nobody else can have it for that price. */
export interface BatchSales extends Omit<SaleBatch, 'bookingFeeMinor'> {
  ticketType: string;
  currency: string;
  sold: number;
  held: number;
  /** On an event that is on sale. */
  mayChange: BatchChange;
}

/** sales - refunded - fee - gst = yours, always. */
export interface Receipt {
  currency: string;
  salesMinor: number;
  refundedMinor: number;
  feeMinor: number;
  gstMinor: number;
  yoursMinor: number;
}

export interface ShowSales extends EventPeople, Visit {
  now: Date;
  show: ShowRow;
  doorsAt: Date | null;
  /** A form filled the end in, and nobody has said yet that it is right. */
  endIsGuess: boolean;
  description: string | null;
  category: EventCategory;
  type: EventType | null;
  suggestedType: string | null;
  minAge: number | null;
  /** Somebody has said that everybody may come. */
  allAges: boolean;
  languages: Language[];
  terms: string | null;
  holdTtlSeconds: number;
  maxTicketsPerHold: number;
  /** For all orders of one buyer together. Null: no limit. */
  maxTicketsPerPerson: number | null;
  sections: SectionSales[];
  /** In the order they sell, one ticket type after the other. None for types with one price. */
  batches: BatchSales[];
  place: { venueId: string; city: string | null; address: string | null };
  /** Of the tickets sold, those whose buyers had been on Explore first. */
  fromExplore: number;
  /** How many people want to hear when places come back, rounded down to `WAITING_STEP`: 0 is fewer than that. Never who. */
  waiting: number;
  /** Null for someone who may not see orders, and before the first paid sale. */
  money: Receipt | null;
}

/** Before an event is cancelled: whom it concerns. After: how far their refunds are. */
export interface EventCancellation {
  /** Null: it is not cancelled. */
  cancelledAt: Date | null;
  /** Everybody who has tickets that still stand and whom we can write to: with an account, or with an address left at the box office. */
  people: number;
  /** Those with a pass for the whole series, when this is one date of it. Cancelling the date refunds none of them. */
  passHolders: number;
  /** The pass that has to be cancelled first, because this is the last date of its series that still stands. */
  passFirst: string | null;
  /** Paid orders, one each. `refused`: the provider would not send it, so a person has to try again. */
  refunds: { total: number; refunded: number; underway: number; refused: number };
  /** Paid outside Kataar, so only the organizer can give the money back. The first hundred, and how many there are. */
  outside: {
    count: number;
    totalMinor: number;
    currency: string | null;
    orders: {
      id: string;
      reference: string;
      createdAt: Date;
      tickets: number;
      totalMinor: number;
    }[];
  };
}

/** How many refused refunds of an event are tried again. */
export interface RetriedRefunds {
  refunds: number;
}

export interface OrderRow {
  /** The hold's id: a hold has at most one booking and one payment that counts. */
  id: string;
  /** What people read out to each other. */
  reference: string;
  status: OrderStatus;
  /** The provider would not send the money back, so it is still owed. */
  refundRefused: boolean;
  createdAt: Date;
  event: {
    id: string;
    name: string;
    startsAt: Date;
    timezone: string;
    /** Called off. */ cancelled: boolean;
  };
  /** Null when nobody asked at the box office. A name can be empty, and there an address can be missing. */
  buyer: { name: string; email: string | null } | null;
  /** Sold by the organizer, and not in the store. `paidBy` is null when nobody said how. */
  boxOffice: { paidBy: PaidBy | null } | null;
  tickets: number;
  /** The tickets, at the organizer's prices. */
  totalMinor: number;
  /** What the buyer paid Kataar on top, GST included. It goes back with a refund. */
  bookingFeeMinor: number;
  currency: string;
  provider: PaymentProviderName | null;
}

export interface OrderList {
  orders: OrderRow[];
  nextCursor: string | null;
}

export interface OrderView extends OrderRow {
  venue: string;
  checkoutId: string | null;
  lines: {
    id: string;
    section: string;
    seat: { row: string; number: number } | null;
    ticketType: string;
    priceMinor: number;
    cancelled: boolean;
  }[];
  /** Null for free tickets and for those sold outside Kataar's payments. */
  payment: {
    provider: PaymentProviderName;
    providerPaymentId: string | null;
    feeMinor: number;
    gstMinor: number;
    yoursMinor: number;
  } | null;
  refunds: {
    id: string;
    reason: RefundReason;
    status: RefundStatus;
    amountMinor: number;
    currency: string;
    providerRefundId: string | null;
    createdAt: Date;
    updatedAt: Date;
  }[];
}

export interface MoneyView {
  /** One per currency; never added together. */
  totals: (Receipt & {
    owedToBuyersMinor: number;
    /** Bookings confirmed without a payment through Kataar. Not part of the receipt. */
    outsideMinor: number;
  })[];
  shows: (Receipt & { event: { id: string; name: string; startsAt: Date; timezone: string } })[];
}

/** What was sold at the box office on a day in India, for whoever counts the till. */
export interface TillView {
  day: string;
  /** One for each way to pay and currency. */
  ways: {
    paidBy: PaidBy | null;
    currency: string;
    /** Sold that day, whatever has become of them. */
    orders: number;
    tickets: number;
    soldMinor: number;
    /** Given back that day, also for older orders. What a cancelled event owes its buyers is not in it. */
    returnedMinor: number;
  }[];
}
