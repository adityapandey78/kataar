import { sql } from 'drizzle-orm';
import { pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { organization } from '@/common/db/schema/auth.js';
import { DOMAIN_EVENT_TYPES } from '@/common/events/domain-events.js';

// Both are platform tables without row-level security, like payment_routes: the worker reads them for every
// organization, and they hold only ids. Everything an id points to is still read through the tenant.

/** Events waiting to be published to Kafka, written in the transaction that made them true. Deleted once published. */
export const outboxEvents = pgTable('outbox_events', {
  id: uuid('id')
    .primaryKey()
    .default(sql`uuidv7()`),
  orgId: uuid('org_id')
    .notNull()
    .references(() => organization.id, { onDelete: 'cascade' }),
  type: text('type', { enum: DOMAIN_EVENT_TYPES }).notNull(),
  bookingId: uuid('booking_id').notNull(),
});

/** Which events each consumer has finished: Kafka may deliver one twice. */
export const processedEvents = pgTable(
  'processed_events',
  {
    consumer: text('consumer').notNull(),
    eventId: uuid('event_id').notNull(),
    // ponytail: rows are never removed; sweep those older than the topic's retention once the table is large.
    processedAt: timestamp('processed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.consumer, table.eventId] })],
);
