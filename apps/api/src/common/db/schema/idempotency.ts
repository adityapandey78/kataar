import { integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { IDEMPOTENCY_STATES } from '@/common/constants/idempotency.js';
import { tenantIsolation, tenantOrgId } from '@/common/db/schema/rls.js';

export const idempotencyState = pgEnum('idempotency_state', IDEMPOTENCY_STATES);

export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    orgId: tenantOrgId(),
    key: text('key').notNull(),
    requestHash: text('request_hash').notNull(),
    state: idempotencyState('state').notNull(),
    responseStatus: integer('response_status'),
    responseBody: jsonb('response_body'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.orgId, table.key] }), tenantIsolation(table.orgId)],
);
