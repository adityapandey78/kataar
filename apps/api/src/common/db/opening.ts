import { sql } from 'drizzle-orm';
import { events } from '@/common/db/schema/index.js';

/** When an event's sales open, or null once they have: so buyers' pages need no clock to tell the two apart. */
export const openingAhead = (now: Date) =>
  sql<Date | null>`case when ${events.salesOpenAt} > ${now.toISOString()}::timestamptz then ${events.salesOpenAt} end`.mapWith(events.salesOpenAt);
