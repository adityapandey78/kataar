import { setTimeout as sleep } from 'node:timers/promises';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Consumer, stringDeserializers } from '@platformatic/kafka';
import { asc, eq } from 'drizzle-orm';
import type { Tx } from '../../common/db/db.js';
import { bookings, events, holds, organization, processedEvents, tickets, user, venues, venueSeats, venueSections } from '../../common/db/schema/index.js';
import { TenantDb } from '../../common/db/tenant-db.service.js';
import { describeError } from '../../common/errors/describe-error.js';
import { BOOKING_EVENTS_TOPIC, type DomainEvent, domainEventSchema } from '../../common/events/domain-events.js';
import { MailService } from '../../common/mail/mail.service.js';
import { ENV, type Env } from '../../config/env.js';
import { bookingEmail, type EmailedBooking } from '../domain/booking-email.js';
import { pause, untilStopped } from '../helpers/until-stopped.js';

const CONSUMER = 'booking-emails';
const RETRY_MS = { first: 500, max: 30_000 };
/** Tries for an address the mail server turns away for now (full mailbox); every other buyer waits meanwhile. */
const MAX_ADDRESS_TRIES = 4;
const COMMIT_WAIT_MS = 5_000;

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
    return untilStopped(signal, this.logger, () => this.consume(signal));
  }

  private async consume(signal: AbortSignal): Promise<void> {
    const consumer = new Consumer({
      groupId: `kataar-${CONSUMER}`,
      clientId: `kataar-${CONSUMER}`,
      bootstrapBrokers: this.env.KAFKA_BROKERS,
      deserializers: stringDeserializers,
    });
    try {
      // A group with no history starts at the oldest event, so nothing sold before its first start is skipped.
      const stream = await consumer.consume({ topics: [BOOKING_EVENTS_TOPIC], mode: 'committed', fallbackMode: 'earliest', autocommit: false });
      const stop = () => void stream.close();
      // The client reports a lost group membership only here. Closing the stream makes `untilStopped` join again.
      consumer.on('error', (error: unknown) => {
        this.logger.error(`Kafka consumer failed: ${describeError(error)}`);
        stop();
      });
      signal.addEventListener('abort', stop, { once: true });
      if (signal.aborted) stop();
      try {
        for await (const message of stream) {
          const finished = await this.handleUntilDone(message.value, signal);
          if (!finished) break; // shutting down: not committed, so the next worker gets it
          // While the group is rebalancing at shutdown a commit may never answer. Uncommitted events are only repeated.
          await Promise.race([message.commit(), sleep(COMMIT_WAIT_MS, undefined, { ref: false })]);
        }
      } finally {
        signal.removeEventListener('abort', stop);
      }
    } finally {
      await consumer.close(true);
    }
  }

  /**
   * Retries an outage (mail server, database) for as long as it lasts: it would fail every other email too.
   * An event that can never succeed, or whose address keeps being turned away, is logged and skipped. False when stopped before the event was handled.
   */
  private async handleUntilDone(value: string | undefined, signal: AbortSignal): Promise<boolean> {
    const parsed = domainEventSchema.safeParse(parseJson(value));
    if (!parsed.success) {
      this.logger.error('Skipped a message that is not a booking event');
      return true;
    }
    let tries = 0;
    for (let delayMs = RETRY_MS.first; !signal.aborted; delayMs = Math.min(delayMs * 2, RETRY_MS.max)) {
      tries++;
      try {
        await this.handle(parsed.data);
        return true;
      } catch (error) {
        const reason = describeError(error);
        const refusal = refusalOf(error);
        if (refusal === 'for_good' || (refusal === 'for_now' && tries >= MAX_ADDRESS_TRIES)) {
          this.logger.error(`Email for event ${parsed.data.id} was refused: ${reason}`);
          return true;
        }
        this.logger.warn(`Email for event ${parsed.data.id} failed, trying again: ${reason}`);
        await pause(delayMs, signal);
      }
    }
    return false;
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
        timezone: venues.timezone,
        startsAt: events.startsAt,
        totalMinor: bookings.totalMinor,
        currency: bookings.currency,
      })
      .from(bookings)
      .innerJoin(holds, eq(holds.id, bookings.holdId))
      .innerJoin(user, eq(user.id, holds.buyerId))
      .innerJoin(organization, eq(organization.id, bookings.orgId))
      .innerJoin(events, eq(events.id, bookings.eventId))
      .innerJoin(venues, eq(venues.id, events.venueId))
      .where(eq(bookings.id, bookingId));
    if (!booking) return null;
    const { slug, ...details } = booking;
    const booked = await tx
      .select({ section: venueSections.name, seat: { row: venueSeats.rowLabel, number: venueSeats.seatNumber } })
      .from(tickets)
      .innerJoin(venueSections, eq(venueSections.id, tickets.sectionId))
      .leftJoin(venueSeats, eq(venueSeats.id, tickets.seatId))
      .where(eq(tickets.bookingId, bookingId))
      .orderBy(asc(venueSections.id), asc(venueSeats.rowLabel), asc(venueSeats.seatNumber));
    return { ...details, tickets: booked, ticketsUrl: `${this.env.WEB_URL}/${slug}/tickets` };
  }
}

function parseJson(value: string | undefined): unknown {
  try {
    return JSON.parse(value ?? '');
  } catch {
    return undefined;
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
