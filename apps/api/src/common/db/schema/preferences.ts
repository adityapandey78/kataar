import { sql } from 'drizzle-orm';
import { check, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { HOUR_CYCLES, THEMES } from '@kataar/shared';
import { user } from '@/common/db/schema/auth.js';

const oneOf = (values: readonly string[]) =>
  sql.raw(values.map((value) => `'${value}'`).join(', '));

/** Belongs to a person, not to an organization, so row-level security by organization does not apply. */
export const userPreferences = pgTable(
  'user_preferences',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    theme: text('theme', { enum: THEMES }).notNull(),
    hourCycle: text('hour_cycle', { enum: HOUR_CYCLES }).notNull(),
    timezone: text('timezone'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('user_preferences_theme_known', sql`${table.theme} in (${oneOf(THEMES)})`),
    check('user_preferences_hour_cycle_known', sql`${table.hourCycle} in (${oneOf(HOUR_CYCLES)})`),
  ],
);
