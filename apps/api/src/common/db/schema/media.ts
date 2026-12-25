import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import {
  MEDIA_FILE_STATUS,
  MEDIA_FILE_STATUSES,
  MEDIA_KIND,
  MEDIA_KINDS,
  PICTURE_PROBLEMS,
  VIDEO_PROBLEMS,
} from '@kataar/shared';
import { tenantIsolation, tenantOrgId } from '@/common/db/schema/rls.js';

/** A picture or a video somebody sent. The file as it was sent is in the storage under this id. */
export const mediaFiles = pgTable(
  'media_files',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    kind: text('kind', { enum: MEDIA_KINDS }).notNull().default(MEDIA_KIND.PICTURE),
    status: text('status', { enum: MEDIA_FILE_STATUSES })
      .notNull()
      .default(MEDIA_FILE_STATUS.WAITING),
    /** Each kind has its own. */
    problem: text('problem', { enum: [...PICTURE_PROBLEMS, ...VIDEO_PROBLEMS] }),
    width: integer('width'),
    height: integer('height'),
    /** Of a video. */
    seconds: integer('seconds'),
    /**
     * What the folder of the finished files is called, for everybody to read. Null: like this id. A video has a name of its own,
     * because a performer is told the id of what they send, and nobody may find it before its organizer has said yes.
     */
    publishedAs: uuid('published_as'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    unique('media_files_org_id_unique').on(table.orgId, table.id),
    check(
      'media_files_ready_with_size',
      sql`${table.status} <> 'ready' or (${table.width} > 0 and ${table.height} > 0)`,
    ),
    check(
      'media_files_ready_with_length',
      sql`${table.kind} <> 'video' or ${table.status} <> 'ready' or ${table.seconds} > 0`,
    ),
    check(
      'media_files_video_has_address',
      sql`${table.kind} <> 'video' or ${table.publishedAs} is not null`,
    ),
    check(
      'media_files_refused_with_reason',
      sql`(${table.status} = 'refused') = (${table.problem} is not null)`,
    ),
    tenantIsolation(table.orgId),
  ],
);

const waiting = () => ({
  fileId: uuid('file_id')
    .primaryKey()
    .references(() => mediaFiles.id, { onDelete: 'cascade' }),
  orgId: tenantOrgId(),
  dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
  tries: integer('tries').notNull().default(0),
  /** When a worker last took it, so that organizations take turns. */
  takenAt: timestamp('taken_at', { withTimezone: true }),
});

/**
 * Pictures the worker has to look at, and when: to check one that arrived, or to delete one that nobody uses. Without
 * row-level security, like the queue of webhooks: the worker reads it for every organization, and it holds only ids.
 */
export const mediaQueue = pgTable('media_queue', waiting(), (table) => [
  index('media_queue_due_idx').on(table.dueAt),
  index('media_queue_turn_idx').on(table.orgId, table.takenAt),
]);

/** The same for videos. By themselves, so that no picture waits behind a video, and a worker from before there were videos never takes one for a picture. */
export const videoQueue = pgTable('video_queue', waiting(), (table) => [
  index('video_queue_due_idx').on(table.dueAt),
  index('video_queue_turn_idx').on(table.orgId, table.takenAt),
]);
