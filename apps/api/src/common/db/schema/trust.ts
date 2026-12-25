import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { REPORT_REASONS } from '@kataar/shared';
import {
  ORGANIZER_CHECK_STATE,
  ORGANIZER_CHECK_STATES,
  REPORT_ANSWERS,
} from '@/common/constants/trust.js';
import { events } from '@/common/db/schema/catalog.js';
import {
  operatorReads,
  publicReads,
  tenantIsolation,
  tenantOrgId,
} from '@/common/db/schema/rls.js';

/** Kataar's one yes for an organizer, before Explore shows them. A row from the moment their first event could be there. */
export const organizerChecks = pgTable(
  'organizer_checks',
  {
    orgId: tenantOrgId().primaryKey(),
    state: text('state', { enum: ORGANIZER_CHECK_STATES })
      .notNull()
      .default(ORGANIZER_CHECK_STATE.WAITING),
    /** For the organizer, as they read it. */
    reason: text('reason'),
    askedAt: timestamp('asked_at', { withTimezone: true }).notNull(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'organizer_checks_decided',
      sql`(${table.state} = 'waiting') = (${table.decidedAt} is null)`,
    ),
    check(
      'organizer_checks_reason',
      sql`(${table.state} = 'not_yet') = (${table.reason} is not null)`,
    ),
    tenantIsolation(table.orgId),
    publicReads(sql`${table.state} = 'approved'`),
    operatorReads(),
  ],
);

/** What anybody told us about an event. No route shows it to its organizer: whoever reports has to be safe from them. */
export const eventReports = pgTable(
  'event_reports',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    eventId: uuid('event_id').notNull(),
    reason: text('reason', { enum: REPORT_REASONS }).notNull(),
    details: text('details'),
    /** Null: they want no answer. */
    email: text('email'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    /** Null: nobody has settled it yet. */
    answer: text('answer', { enum: REPORT_ANSWERS }),
    answerText: text('answer_text'),
    answeredAt: timestamp('answered_at', { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: 'event_reports_event_same_org_fk',
      columns: [table.orgId, table.eventId],
      foreignColumns: [events.orgId, events.id],
    }).onDelete('cascade'),
    unique('event_reports_org_id_unique').on(table.orgId, table.id),
    index('event_reports_event_idx').on(table.eventId, table.createdAt),
    index('event_reports_open_idx')
      .on(table.createdAt)
      .where(sql`${table.answer} is null`),
    check('event_reports_answered', sql`(${table.answer} is null) = (${table.answeredAt} is null)`),
    tenantIsolation(table.orgId),
    operatorReads(),
  ],
);
