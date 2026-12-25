import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { eventPeople, events } from '@/common/db/schema/catalog.js';
import { mediaFiles } from '@/common/db/schema/media.js';
import { tenantIsolation, tenantOrgId } from '@/common/db/schema/rls.js';

/** A video that a performer sends without an account, through a link its organizer made. Buyers see it once the organizer has said yes. */
export const eventGreetings = pgTable(
  'event_greetings',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    eventId: uuid('event_id').notNull(),
    /** The performer, on this event. What they are called stands there. */
    personId: uuid('person_id').notNull(),
    /** SHA-256 of the link's token. The token itself is nowhere, so nobody who reads this table can use a link. */
    tokenHash: text('token_hash').notNull(),
    linkExpiresAt: timestamp('link_expires_at', { withTimezone: true }).notNull(),
    /** How many files were asked for through the link, whether they came or not. */
    tries: integer('tries').notNull().default(0),
    /** The last of them. */
    fileId: uuid('file_id'),
    /** What is said in it. */
    words: text('words'),
    /** When the organizer said yes. Null: nobody but them sees it. */
    shownAt: timestamp('shown_at', { withTimezone: true }),
    /** Every date of its series shows it, and not only this one. */
    onAllDates: boolean('on_all_dates').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    unique('event_greetings_token_unique').on(table.tokenHash),
    index('event_greetings_person_idx').on(table.eventId, table.personId),
    index('event_greetings_file_idx')
      .on(table.fileId)
      .where(sql`${table.fileId} is not null`),
    foreignKey({
      name: 'event_greetings_event_same_org_fk',
      columns: [table.orgId, table.eventId],
      foreignColumns: [events.orgId, events.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'event_greetings_person_fk',
      columns: [table.eventId, table.personId],
      foreignColumns: [eventPeople.eventId, eventPeople.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'event_greetings_file_same_org_fk',
      columns: [table.orgId, table.fileId],
      foreignColumns: [mediaFiles.orgId, mediaFiles.id],
    }),
    check(
      'event_greetings_shown_with_file',
      sql`${table.shownAt} is null or ${table.fileId} is not null`,
    ),
    tenantIsolation(table.orgId),
  ],
);
