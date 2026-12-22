import { sql } from 'drizzle-orm';
import { index, pgTable, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { user } from '@/common/db/schema/auth.js';
import { events, ticketTypes, venueSeats, venueSections } from '@/common/db/schema/catalog.js';
import { bookings } from '@/common/db/schema/inventory.js';
import { tenantIsolation, tenantOrgId } from '@/common/db/schema/rls.js';

/** One admission: a seat, or one general admission place. Written in the transaction that sells the booking. */
export const tickets = pgTable(
  'tickets',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    // Null for tickets sold outside the storefront (box office, API).
    ownerId: uuid('owner_id').references(() => user.id, { onDelete: 'restrict' }),
    ticketTypeId: uuid('ticket_type_id')
      .notNull()
      .references(() => ticketTypes.id, { onDelete: 'restrict' }),
    sectionId: uuid('section_id')
      .notNull()
      .references(() => venueSections.id, { onDelete: 'restrict' }),
    // Null for general admission.
    seatId: uuid('seat_id').references(() => venueSeats.id, { onDelete: 'restrict' }),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull(),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  },
  (table) => [
    // Two valid tickets for one seat are impossible, even if the code that sells seats is wrong.
    uniqueIndex('tickets_valid_seat_unique').on(table.eventId, table.seatId).where(sql`${table.cancelledAt} is null and ${table.seatId} is not null`),
    index('tickets_booking_idx').on(table.bookingId),
    index('tickets_owner_idx').on(table.ownerId).where(sql`${table.ownerId} is not null`),
    tenantIsolation(table.orgId),
  ],
);
