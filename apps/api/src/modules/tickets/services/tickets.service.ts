import type { KeyObject } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, type SQL, sql } from 'drizzle-orm';
import { returnBy, TICKET_ERROR, type TicketCodes, type TicketView } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { isCheckoutOfBooking } from '@/common/db/booking-payment.js';
import { coordinatesOf } from '@/common/db/coordinates.js';
import { movesSince } from '@/common/db/event-moves.js';
import { isCancelled } from '@/common/db/event-times.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import {
  bookings,
  checkouts,
  events,
  tickets,
  ticketTypes,
  venueGates,
  venues,
  venueSeats,
  venueSections,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import { ENV, type Env } from '@/config/env.js';
import { signTicketCodes, ticketKeyPair } from '@/modules/tickets/domain/ticket-code.js';
import { ticketEventColumns } from '@/modules/tickets/helpers/ticket-event-columns.js';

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
  loadWallet(orgId: string, ownerId: string): Promise<{ tickets: TicketView[] }> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const rows = await selectTickets(tx)
        .where(eq(tickets.ownerId, ownerId))
        .orderBy(
          desc(events.startsAt),
          asc(events.id),
          asc(venueSections.id),
          asc(venueSeats.rowLabel),
          asc(venueSeats.seatNumber),
          asc(tickets.id),
        )
        .limit(WALLET_SIZE);
      return { tickets: rows.map(toTicketView) };
    });
  }

  /** The QR codes to show at the gate, for the ticket's owner. */
  createCodes(orgId: string, ownerId: string, ticketId: string): Promise<TicketCodes> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const ticket = firstOrNotFound(
        await tx
          .select({
            eventId: tickets.eventId,
            cancelledAt: sql<Date | null>`coalesce(${tickets.cancelledAt}, ${events.cancelledAt})`,
          })
          .from(tickets)
          .innerJoin(events, eq(events.id, tickets.eventId))
          .where(and(eq(tickets.id, ticketId), eq(tickets.ownerId, ownerId))),
        'Ticket',
      );
      if (ticket.cancelledAt !== null) {
        throw new ConflictError(TICKET_ERROR.CANCELLED, 'This ticket was cancelled');
      }
      const now = this.clock.now();
      return {
        now,
        codes: signTicketCodes(
          this.privateKey,
          { ticketId, eventId: ticket.eventId },
          now,
          CODES_PER_REQUEST,
        ),
      };
    });
  }
}

const movesSinceBuying = movesSince(tickets.eventId, bookings.holdId);

const selectTickets = (tx: Tx) =>
  tx
    .select({
      id: tickets.id,
      bookingId: tickets.bookingId,
      // With its event, and not only once its order has been given back
      status: sql<
        TicketView['status']
      >`case when ${tickets.cancelledAt} is null and not ${isCancelled} then 'valid' else 'cancelled' end`,
      ticketType: ticketTypes.name,
      section: venueSections.name,
      seat: { row: venueSeats.rowLabel, number: venueSeats.seatNumber },
      event: ticketEventColumns,
      gate: {
        name: venueGates.name,
        coordinates: coordinatesOf(venueGates),
        note: venueGates.note,
      },
      boughtFor: movesSinceBuying.boughtFor.mapWith(events.startsAt) as SQL<Date | null>,
      movedAt: movesSinceBuying.lastAt.mapWith(events.startsAt) as SQL<Date | null>,
      paidMinor: sql<number>`coalesce(${checkouts.amountMinor}, ${bookings.totalMinor})`.mapWith(
        Number,
      ),
      currency: bookings.currency,
      paidOutside: sql<boolean>`${checkouts.id} is null and ${bookings.totalMinor} > 0`,
    })
    .from(tickets)
    .innerJoin(bookings, eq(bookings.id, tickets.bookingId))
    .leftJoin(checkouts, isCheckoutOfBooking)
    .innerJoin(events, eq(events.id, tickets.eventId))
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(ticketTypes, eq(ticketTypes.id, tickets.ticketTypeId))
    .innerJoin(venueSections, eq(venueSections.id, tickets.sectionId))
    .leftJoin(venueSeats, eq(venueSeats.id, tickets.seatId))
    .leftJoin(venueGates, eq(venueGates.id, venueSections.gateId));

type SelectedTicket = Awaited<ReturnType<typeof selectTickets>>[number];

const toTicketView = ({
  boughtFor,
  movedAt,
  paidMinor,
  currency,
  paidOutside,
  ...ticket
}: SelectedTicket): TicketView => {
  if (!boughtFor || !movedAt) {
    return { ...ticket, moved: null };
  }
  const returnableUntil = paidOutside ? null : returnBy(movedAt, ticket.event.startsAt);
  return { ...ticket, moved: { from: boughtFor, returnBy: returnableUntil, paidMinor, currency } };
};
