import { sql } from 'drizzle-orm';
import { check, date, integer, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

// Whether Explore has what people look for. Counts by day, without anything about who asked, so both do without row-level security:
// they belong to no organization.

export const searchDays = pgTable('search_days', {
  /** In India. */
  day: date('day').primaryKey(),
  asked: integer('asked').notNull(),
  foundNothing: integer('found_nothing').notNull(),
});

export const emptySearches = pgTable(
  'empty_searches',
  {
    day: date('day').notNull(),
    /** Without small words. Empty: only a city or a kind was chosen, or the words could have told who somebody is. */
    words: text('words').notNull(),
    /** Empty: all of India. */
    city: text('city').notNull(),
    /** A type or a category. Empty: any. */
    kind: text('kind').notNull(),
    times: integer('times').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.day, table.words, table.city, table.kind] }),
    check('empty_searches_times', sql`${table.times} > 0`),
  ],
);
