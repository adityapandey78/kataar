import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { MEDIA_FILE_STATUSES, PICTURE_PROBLEMS } from '@kataar/shared';
import { tenantIsolation, tenantOrgId } from '@/common/db/schema/rls.js';

/** A picture somebody sent. The file itself is in the storage, under this id. */
export const mediaFiles = pgTable(
  'media_files',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    status: text('status', { enum: MEDIA_FILE_STATUSES }).notNull().default('waiting'),
    problem: text('problem', { enum: PICTURE_PROBLEMS }),
    width: integer('width'),
    height: integer('height'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    unique('media_files_org_id_unique').on(table.orgId, table.id),
    check('media_files_ready_with_size', sql`${table.status} <> 'ready' or (${table.width} > 0 and ${table.height} > 0)`),
    check('media_files_refused_with_reason', sql`(${table.status} = 'refused') = (${table.problem} is not null)`),
    tenantIsolation(table.orgId),
  ],
);

/**
 * Files the worker has to look at, and when: to check one that arrived, or to delete one that nobody uses. Without
 * row-level security, like the queue of webhooks: the worker reads it for every organization, and it holds only ids.
 */
export const mediaQueue = pgTable(
  'media_queue',
  {
    fileId: uuid('file_id')
      .primaryKey()
      .references(() => mediaFiles.id, { onDelete: 'cascade' }),
    orgId: tenantOrgId(),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
    tries: integer('tries').notNull().default(0),
  },
  (table) => [index('media_queue_due_idx').on(table.dueAt)],
);
