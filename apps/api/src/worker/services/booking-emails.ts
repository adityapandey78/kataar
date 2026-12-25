import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import type { Tx } from '@/common/db/db.js';
import { bookings, checkouts, events, holds, organization, processedEvents, tickets, user, venueGates, venues, venueSeats, venueSections } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { describeError } from '@/common/errors/describe-error.js';
import type { DomainEvent } from '@/common/events/domain-events.js';
import { MailService } from '@/common/mail/mail.service.js';
import { ENV, type Env } from '@/config/env.js';
import { bookingEmail, type EmailedBooking } from '@/worker/domain/booking-email.js';
import { followBookingEvents } from '@/worker/helpers/follow-booking-events.js';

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
    return followBookingEvents({ name: CONSUMER, brokers: this.env.KAFKA_BROKERS, logger: this.logger, signal, handle: (event, tries) => this.sendOrSkip(event, tries) });
  }

  /** Throws for an outage (mail server, database), which would fail every other email too. An address that is turned away is logged and skipped. */
  private async sendOrSkip(event: DomainEvent, tries: number): Promise<void> {
    try {
      await this.handle(event);
    } catch (error) {
      const refusal = refusalOf(error);
      if (refusal === null || (refusal === 'for_now' && tries < MAX_ADDRESS_TRIES)) throw error;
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
      if (claimed.length === 0) return;
      const booking = await this.findBooking(tx, event.bookingId);
      if (booking) await this.mail.send(bookingEmail(event.type, booking));
    });
  }

  /** Null for a booking with no buyer to write to (box office). */
  private async findBooking(tx: Tx, bookingId: string): Promise<EmailedBooking | null> {
    const [booking] = await tx
      .select({
        to: user.email,
        organizer: organization.name,
        slug: organization.slug,
        event: events.name,
        venue: venues.name,
        city: venues.city,
        address: venues.address,
        timezone: venues.timezone,
        startsAt: events.startsAt,
        endsAt: events.endsAt,
        doorsAt: events.doorsAt,
        // The box office writes to nobody, but a free ticket has no checkout
        paidMinor: sql<number>`coalesce(${checkouts.amountMinor}, ${bookings.totalMinor})`.mapWith(Number),
        bookingFeeMinor: sql<number>`coalesce(${checkouts.amountMinor} - ${bookings.totalMinor}, 0)`.mapWith(Number),
        currency: bookings.currency,
      })
      .from(bookings)
      .innerJoin(holds, eq(holds.id, bookings.holdId))
      // By the hold, which has an index. Only one of its checkouts can have been paid
      .leftJoin(checkouts, and(eq(checkouts.holdId, bookings.holdId), ne(checkouts.status, 'failed')))
      .innerJoin(user, eq(user.id, holds.buyerId))
      .innerJoin(organization, eq(organization.id, bookings.orgId))
      .innerJoin(events, eq(events.id, bookings.eventId))
      .innerJoin(venues, eq(venues.id, events.venueId))
      .where(eq(bookings.id, bookingId));
    if (!booking) return null;
    const { slug, ...details } = booking;
    const booked = await tx
      .select({ section: venueSections.name, gate: venueGates.name, seat: { row: venueSeats.rowLabel, number: venueSeats.seatNumber } })
      .from(tickets)
      .innerJoin(venueSections, eq(venueSections.id, tickets.sectionId))
      .leftJoin(venueSeats, eq(venueSeats.id, tickets.seatId))
      .leftJoin(venueGates, eq(venueGates.id, venueSections.gateId))
      .where(eq(tickets.bookingId, bookingId))
      .orderBy(asc(venueSections.id), asc(venueSeats.rowLabel), asc(venueSeats.seatNumber));
    return { ...details, tickets: booked, ticketsUrl: `${this.env.WEB_URL}/${slug}/tickets` };
  }
}

/**
 * Whether the mail server turned away this one message: its recipient or its content. Null for everything else, a
 * refused login or sender included, since that would fail every other email too.
 */
function refusalOf(error: unknown): 'for_good' | 'for_now' | null {
  const { command, responseCode } = error as { command?: string; responseCode?: number };
  if (responseCode === undefined || (command !== 'RCPT TO' && command !== 'DATA')) return null;
  if (responseCode >= 500) return 'for_good';
  return command === 'RCPT TO' ? 'for_now' : null;
}
