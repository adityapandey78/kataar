import { type SQL, type SQLWrapper, sql } from 'drizzle-orm';

/** Adds up a column over the rows that match, 0 when there are none. */
export const sumWhere = (amount: SQLWrapper, condition: SQL = sql`true`) =>
  sql<number>`coalesce(sum(${amount}) filter (where ${condition}), 0)`.mapWith(Number);
