import { sql } from 'drizzle-orm';
import {
  boolean,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  DELIVERY_STATE,
  DELIVERY_STATES,
  WEBHOOK_MESSAGE_TYPES,
  type WebhookEvent,
} from '@kataar/shared';
import { tenantIsolation, tenantOrgId } from '@/common/db/schema/rls.js';

/** Where an organization's own software hears about bookings. Its signing secret is computed, not stored. */
export const webhookEndpoints = pgTable(
  'webhook_endpoints',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    url: text('url').notNull(),
    events: text('events').array().$type<WebhookEvent[]>().notNull(),
    // Null while it is off. What happened before this moment is never sent.
    enabledSince: timestamp('enabled_since', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    unique('webhook_endpoints_org_id_unique').on(table.orgId, table.id),
    tenantIsolation(table.orgId),
  ],
);

/** One message to one address, with every try of it. "Send again" makes a new one with the same event id. */
// ponytail: rows are never removed; sweep those older than a month once the table is large.
export const webhookDeliveries = pgTable(
  'webhook_deliveries',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    endpointId: uuid('endpoint_id').notNull(),
    eventId: uuid('event_id').notNull(),
    type: text('type', { enum: WEBHOOK_MESSAGE_TYPES }).notNull(),
    isRepeat: boolean('is_repeat').notNull().default(false),
    // Kept as sent, since the signature covers every character.
    body: text('body').notNull(),
    state: text('state', { enum: DELIVERY_STATES }).notNull().default(DELIVERY_STATE.WAITING),
    tries: integer('tries').notNull().default(0),
    responseStatus: integer('response_status'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    triedAt: timestamp('tried_at', { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: 'webhook_deliveries_endpoint_same_org_fk',
      columns: [table.orgId, table.endpointId],
      foreignColumns: [webhookEndpoints.orgId, webhookEndpoints.id],
    }).onDelete('cascade'),
    // Kafka may hand the same event over twice.
    uniqueIndex('webhook_deliveries_event_once')
      .on(table.endpointId, table.eventId)
      .where(sql`not ${table.isRepeat}`),
    index('webhook_deliveries_endpoint_idx').on(table.endpointId, table.id),
    tenantIsolation(table.orgId),
  ],
);

/**
 * Messages still to be sent, and when. Without row-level security, like the outbox: the worker reads it for every
 * organization, and it holds only ids.
 */
export const webhookQueue = pgTable(
  'webhook_queue',
  {
    deliveryId: uuid('delivery_id')
      .primaryKey()
      .references(() => webhookDeliveries.id, { onDelete: 'cascade' }),
    orgId: tenantOrgId(),
    endpointId: uuid('endpoint_id').notNull(),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('webhook_queue_due_idx').on(table.dueAt),
    index('webhook_queue_endpoint_idx').on(table.endpointId),
  ],
);
