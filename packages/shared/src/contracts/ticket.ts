import type { EventType } from '../constants/event-types.ts';
import type { EventCategory } from '../constants/event.ts';
import type { TicketStatus } from '../constants/ticket.ts';
import type { Coordinates, Gate } from './place.ts';
import type { Visit } from './visit.ts';

export interface TicketView {
  id: string;
  bookingId: string;
  status: TicketStatus;
  ticketType: string;
  section: string;
  /** Null for standing places. */
  seat: { row: string; number: number } | null;
  /** The way in for this section. Null: any. */
  gate: Gate | null;
  event: Pick<Visit, 'bring' | 'openingHours'> & {
    id: string;
    name: string;
    category: EventCategory;
    type: EventType | null;
    /** A ticket for all dates of its series. */
    isPass: boolean;
    startsAt: Date;
    endsAt: Date | null;
    endIsGuess: boolean;
    doorsAt: Date | null;
    venue: string;
    city: string | null;
    address: string | null;
    coordinates: Coordinates | null;
    timezone: string;
    /** Its organizer has called it off. Its tickets are `cancelled`. */
    cancelled: boolean;
  };
  /** Its event was given another date after this order was begun. Null: it takes place when it was bought for. */
  moved: {
    /** The start it was bought for. */
    from: Date;
    /** Until then its buyer can give the whole order back for all of its money. Null: they paid the organizer and not Kataar, so only the organizer can give it back. */
    returnBy: Date | null;
    /** All that was paid for the whole order, booking fee included. */
    paidMinor: number;
    currency: string;
  } | null;
}

export interface TicketCode {
  code: string;
  validFrom: Date;
  validUntil: Date;
}

export interface TicketCodes {
  /** The server's clock when it answered: a phone whose clock is off still shows the code that is current there. */
  now: Date;
  /** The current code first, then the ones after it. */
  codes: TicketCode[];
}
