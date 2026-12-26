import { type SQL, type SQLWrapper, sql } from 'drizzle-orm';

export const sumWhere = (amount: SQLWrapper, condition: SQL = sql`true`) =>
  sql<number>`coalesce(sum(${amount}) filter (where ${condition}), 0)`.mapWith(Number);
