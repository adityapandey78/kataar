import { sql } from 'drizzle-orm';
import { index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { MailKind } from '@/common/constants/mails.js';
import { user } from '@/common/db/schema/auth.js';
import { eventMoves, events } from '@/common/db/schema/catalog.js';
import { bookings } from '@/common/db/schema/inventory.js';
import { tenantOrgId } from '@/common/db/schema/rls.js';
import { eventReports } from '@/common/db/schema/trust.js';

/**
 * Mails the worker has to send, and when. It writes each from what is true at that moment, so nobody is told what no longer holds.
 * Without row-level security, like the queue of webhooks: the worker reads it for every organization, and it holds only ids.
 */
export const mailQueue = pgTable(
  'mail_queue',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    /** Text and not an enum, so that a new kind needs no migration. */
    kind: text('kind').$type<MailKind>().notNull(),
    orgId: tenantOrgId(),
    eventId: uuid('event_id').references(() => events.id, { onDelete: 'cascade' }),
    /** Null: the owners of the organization, or Kataar. It follows from the kind. */
    userId: uuid('user_id').references(() => user.id, { onDelete: 'cascade' }),
    /** Instead of a user, for somebody who left only an address at the box office: one of their orders. */
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'cascade' }),
    reportId: uuid('report_id').references(() => eventReports.id, { onDelete: 'cascade' }),
    /** Which of its moves a mail about a new date tells of. */
    moveId: uuid('move_id').references(() => eventMoves.id, { onDelete: 'cascade' }),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
    tries: integer('tries').notNull().default(0),
  },
  (table) => [index('mail_queue_due_idx').on(table.dueAt)],
);
