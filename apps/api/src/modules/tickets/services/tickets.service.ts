import type { KeyObject } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { CLOCK, type Clock } from '../../../common/clock/clock.js';
import { events, tickets, ticketTypes, venues, venueSeats, venueSections } from '../../../common/db/schema/index.js';
import { TenantDb } from '../../../common/db/tenant-db.service.js';
import { ConflictError } from '../../../common/errors/domain-error.js';
import { ENV, type Env } from '../../../config/env.js';
import { signTicketCodes, ticketKeyPair } from '../domain/ticket-code.js';

/** Five minutes of codes per request. */
const CODES_PER_REQUEST = 10;
const WALLET_SIZE = 200;

/** A buyer's tickets in one store. */
@Injectable()
export class TicketsService {
  private readonly privateKey: KeyObject;

  constructor(
    @Inject(ENV) env: Env,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
  ) {
    this.privateKey = ticketKeyPair(env.TICKET_SIGNING_KEY).privateKey;
  }

  // ponytail: the latest 200 tickets, no paging; add a cursor when a buyer owns more in one store.
  wallet(orgId: string, ownerId: string) {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const rows = await tx
        .select({
          id: tickets.id,
          bookingId: tickets.bookingId,
          status: sql<'valid' | 'cancelled'>`case when ${tickets.cancelledAt} is null then 'valid' else 'cancelled' end`,
          ticketType: ticketTypes.name,
          section: venueSections.name,
          seat: { row: venueSeats.rowLabel, number: venueSeats.seatNumber },
          event: { id: events.id, name: events.name, startsAt: events.startsAt, venue: venues.name, timezone: venues.timezone },
        })
        .from(tickets)
        .innerJoin(events, eq(events.id, tickets.eventId))
        .innerJoin(venues, eq(venues.id, events.venueId))
        .innerJoin(ticketTypes, eq(ticketTypes.id, tickets.ticketTypeId))
        .innerJoin(venueSections, eq(venueSections.id, tickets.sectionId))
        .leftJoin(venueSeats, eq(venueSeats.id, tickets.seatId))
        .where(eq(tickets.ownerId, ownerId))
        .orderBy(desc(events.startsAt), asc(events.id), asc(venueSections.id), asc(venueSeats.rowLabel), asc(venueSeats.seatNumber), asc(tickets.id))
        .limit(WALLET_SIZE);
      return { tickets: rows };
    });
  }

  /** The QR codes to show at the gate, for the ticket's owner. */
  codes(orgId: string, ownerId: string, ticketId: string) {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const [ticket] = await tx
        .select({ eventId: tickets.eventId, cancelledAt: tickets.cancelledAt })
        .from(tickets)
        .where(and(eq(tickets.id, ticketId), eq(tickets.ownerId, ownerId)));
      if (!ticket) throw new NotFoundException('Ticket not found');
      if (ticket.cancelledAt !== null) throw new ConflictError('ticket.cancelled', 'This ticket was cancelled');
      const now = this.clock.now();
      // `now` lets a phone whose clock is off still show the code that is current here.
      return { now, codes: signTicketCodes(this.privateKey, { ticketId, eventId: ticket.eventId }, now, CODES_PER_REQUEST) };
    });
  }
}
