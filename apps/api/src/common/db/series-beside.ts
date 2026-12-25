import { and, eq, isNull, ne } from 'drizzle-orm';
import type { Tx } from '@/common/db/db.js';
import { events } from '@/common/db/schema/index.js';

/** What else of its series has been on sale and is not cancelled: other dates, those that have taken place too, and passes for all of them. */
export async function besideIn(tx: Tx, { id, seriesId }: { id: string; seriesId: string | null }) {
  if (seriesId === null) return [];
  return tx
    .select({ id: events.id, isPass: events.isPass, startsAt: events.startsAt, endsAt: events.endsAt })
    .from(events)
    .where(and(eq(events.seriesId, seriesId), ne(events.id, id), ne(events.status, 'draft'), isNull(events.cancelledAt)));
}
