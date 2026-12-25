import { sql } from 'drizzle-orm';
import {
  boolean,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from '@/common/db/schema/auth.js';
import { events } from '@/common/db/schema/catalog.js';
import { kataarServes, personOwns, tenantOrgId } from '@/common/db/schema/rls.js';

// What a person keeps for later. It belongs to them: an organization's own transactions do not see a row of it, not even for their own events.

const userId = () =>
  uuid('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' });

export const savedEvents = pgTable(
  'saved_events',
  {
    userId: userId(),
    /** One date of a series: the one they looked at. */
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    savedAt: timestamp('saved_at', { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.eventId] }), personOwns(table.userId)],
);

/** Who wants to hear when places of a sold out event come back. */
export const ticketWaits = pgTable(
  'ticket_waits',
  {
    /** Whose event it is, for the worker that counts its places. */
    orgId: tenantOrgId(),
    eventId: uuid('event_id').notNull(),
    userId: userId(),
    askedAt: timestamp('asked_at', { withTimezone: true }).notNull(),
    /** The last time. Null: never. */
    toldAt: timestamp('told_at', { withTimezone: true }),
    /** Their turn is still to come. Off from the moment they are told until the event has been sold out again. */
    waits: boolean('waits').notNull().default(true),
    /** They do not want to hear any more. Kept until the event is over: whoever asks again has the place in the order they had, and hears no second time that day. */
    stopped: boolean('stopped').notNull().default(false),
    /** In the link of the mail that stops it, for whoever is not signed in where they read it. */
    stopCode: uuid('stop_code')
      .notNull()
      .default(sql`gen_random_uuid()`)
      .unique(),
  },
  (table) => [
    primaryKey({ columns: [table.eventId, table.userId] }),
    index('ticket_waits_user_idx').on(table.userId),
    foreignKey({
      name: 'ticket_waits_event_same_org_fk',
      columns: [table.orgId, table.eventId],
      foreignColumns: [events.orgId, events.id],
    }).onDelete('cascade'),
    personOwns(table.userId),
    kataarServes(),
  ],
);
