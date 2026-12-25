import { Inject, Injectable, Logger } from '@nestjs/common';
import { asc, eq, sql } from 'drizzle-orm';
import { isCheckoutOfBooking } from '@/common/db/booking-payment.js';
import { reference } from '@/common/db/reference.js';
import {
  bookings,
  checkouts,
  events,
  holds,
  organization,
  processedEvents,
  refunds,
  tickets,
  user,
  venueGates,
  venues,
  venueSeats,
  venueSections,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { describeError } from '@/common/errors/describe-error.js';
import type { DomainEvent } from '@/common/events/domain-events.js';
import { MailService } from '@/common/mail/mail.service.js';
import { onOneLine } from '@/common/mail/on-one-line.js';
import type { Tx } from '@/common/types/db.js';
import { ENV, type Env } from '@/config/env.js';
import { MAIL_REFUSAL } from '@/worker/constants/worker.js';
import { bookingEmail } from '@/worker/domain/booking-email.js';
import { followBookingEvents } from '@/worker/helpers/follow-booking-events.js';
import { refusalOf } from '@/worker/helpers/mail-refusal.js';
import type { EmailedBooking } from '@/worker/types/domain.js';

const CONSUMER = 'booking-emails';
/** Tries for an address the mail server turns away for now (full mailbox); every other buyer waits meanwhile. */
const MAX_ADDRESS_TRIES = 4;

/** Emails buyers when their booking is confirmed or cancelled. */
@Injectable()
export class BookingEmails {
  private readonly logger = new Logger('BookingEmails');

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly tenantDb: TenantDb,
    private readonly mail: MailService,
  ) {}

  run(signal: AbortSignal): Promise<void> {
    return followBookingEvents({
      name: CONSUMER,
      brokers: this.env.KAFKA_BROKERS,
      logger: this.logger,
      signal,
      handle: (event, tries) => this.sendOrSkip(event, tries),
    });
  }

  /** Throws for an outage (mail server, database), which would fail every other email too. An address that is turned away is logged and skipped. */
  private async sendOrSkip(event: DomainEvent, tries: number): Promise<void> {
    try {
      await this.handle(event);
    } catch (error) {
      const refusal = refusalOf(error);
      if (refusal === null || (refusal === MAIL_REFUSAL.FOR_NOW && tries < MAX_ADDRESS_TRIES)) {
        throw error;
      }
      this.logger.error(`Email for event ${event.id} was refused: ${describeError(error)}`);
    }
  }

  /**
   * Sends inside the transaction that marks the event done: a repeat delivery waits for it, then finds it done. Only a
   * crash between the mail server's yes and the commit sends twice; the other order could lose the email.
   */
  private handle(event: DomainEvent): Promise<void> {
    return this.tenantDb.withTenant(event.orgId, async (tx) => {
      const claimed = await tx
        .insert(processedEvents)
        .values({ consumer: CONSUMER, eventId: event.id })
        .onConflictDoNothing()
        .returning({ eventId: processedEvents.eventId });
      if (claimed.length === 0) {
        return;
      }
      const booking = await this.findBooking(tx, event.bookingId);
      if (booking) {
        await this.mail.send(bookingEmail(event.type, booking));
      }
    });
  }

  /** Null for a booking with nobody to write to: at the box office an address can be left out. */
  private async findBooking(tx: Tx, bookingId: string): Promise<EmailedBooking | null> {
    const booking = await findDetails(tx, bookingId);
    if (!booking?.to) {
      return null;
    }
    const { slug, eventId, isPass, to, ...details } = booking;
    const store = `${this.env.WEB_URL}/${slug}`;
    // The organizer chose these words, and can choose who gets them too
    return {
      ...onOneLine(details),
      to,
      tickets: (await findTickets(tx, bookingId)).map(onOneLine),
      ticketsUrl: `${store}/tickets`,
      calendarUrl: isPass ? null : `${store}/events/${eventId}/calendar.ics`,
    };
  }
}

const findDetails = async (tx: Tx, bookingId: string) => {
  const [booking] = await tx
    .select({
      to: sql<string | null>`coalesce(${user.email}, ${bookings.buyerEmail})`,
      reference: sql<string | null>`case when ${holds.buyerId} is null then ${reference} end`,
      organizer: organization.name,
      slug: organization.slug,
      event: events.name,
      eventId: events.id,
      isPass: events.isPass,
      venue: venues.name,
      city: venues.city,
      address: venues.address,
      timezone: venues.timezone,
      startsAt: events.startsAt,
      endsAt: events.endsAt,
      doorsAt: events.doorsAt,
      // Neither a free ticket nor one from the box office has a checkout
      paidMinor: sql<number>`coalesce(${checkouts.amountMinor}, ${bookings.totalMinor})`.mapWith(
        Number,
      ),
      bookingFeeMinor:
        sql<number>`coalesce(${checkouts.amountMinor} - ${bookings.totalMinor}, 0)`.mapWith(Number),
      // Not for an order that was refunded before that
      isEventOff: sql<boolean>`coalesce(${bookings.cancelledAt} >= ${events.cancelledAt}, false)`,
      isGivenBack: sql<boolean>`exists (select 1 from ${refunds} where ${refunds.checkoutId} = ${checkouts.id} and ${refunds.reason} = 'buyer_request')`,
      paidTo: sql<
        EmailedBooking['paidTo']
      >`case when ${bookings.totalMinor} = 0 then null when ${checkouts.id} is null then 'organizer' else 'kataar' end`,
      currency: bookings.currency,
    })
    .from(bookings)
    .innerJoin(holds, eq(holds.id, bookings.holdId))
    .leftJoin(user, eq(user.id, holds.buyerId))
    .innerJoin(organization, eq(organization.id, bookings.orgId))
    .innerJoin(events, eq(events.id, bookings.eventId))
    .innerJoin(venues, eq(venues.id, events.venueId))
    .leftJoin(checkouts, isCheckoutOfBooking)
    .where(eq(bookings.id, bookingId));
  return booking;
};

const findTickets = (tx: Tx, bookingId: string) => {
  return tx
    .select({
      section: venueSections.name,
      gate: venueGates.name,
      seat: { row: venueSeats.rowLabel, number: venueSeats.seatNumber },
    })
    .from(tickets)
    .innerJoin(venueSections, eq(venueSections.id, tickets.sectionId))
    .leftJoin(venueSeats, eq(venueSeats.id, tickets.seatId))
    .leftJoin(venueGates, eq(venueGates.id, venueSections.gateId))
    .where(eq(tickets.bookingId, bookingId))
    .orderBy(asc(venueSections.id), asc(venueSeats.rowLabel), asc(venueSeats.seatNumber));
};
