import { and, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { EVENT_STATUS } from '@kataar/shared';
import { movesSince } from '@/common/db/event-moves.js';
import { isCancelled } from '@/common/db/event-times.js';
import { events, holds } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';

/** What else of its series has been on sale and is not cancelled: other dates, those that have taken place too, and passes for all of them. */
export const otherEventsOfSeries = async (
  tx: Tx,
  { id, seriesId }: { id: string; seriesId: string | null },
) => {
  if (seriesId === null) {
    return [];
  }
  return tx
    .select({
      id: events.id,
      isPass: events.isPass,
      startsAt: events.startsAt,
      endsAt: events.endsAt,
    })
    .from(events)
    .where(
      and(
        eq(events.seriesId, seriesId),
        ne(events.id, id),
        ne(events.status, EVENT_STATUS.DRAFT),
        isNull(events.cancelledAt),
      ),
    );
};

/**
 * Passes that let people in on this date, whose buyers hear what becomes of it. Waits for orders of them that are being written: those after it
 * see the change themselves. Whoever locks a pass and a date locks the pass first, because an order does: it holds its pass, and then writes to
 * its buyer about a date.
 */
export const passesFor = async (
  tx: Tx,
  date: { id: string; seriesId: string | null },
): Promise<string[]> => {
  const ids = (await otherEventsOfSeries(tx, date))
    .filter(({ isPass }) => isPass)
    .map(({ id }) => id);
  if (ids.length > 0) {
    await tx
      .select({ id: events.id })
      .from(events)
      .where(inArray(events.id, ids))
      .orderBy(events.id)
      .for('update');
  }
  return ids;
};

/** The dates of a pass that were cancelled or moved (`moveId`: for the last time) after somebody had chosen it. */
export const datesChangedSincePurchase = (tx: Tx, passId: string, holdId: string) => {
  const pass = alias(events, 'pass');
  const { lastId } = movesSince(events.id, holdId);
  return tx
    .select({ eventId: events.id, cancelled: isCancelled, moveId: sql<string | null>`${lastId}` })
    .from(events)
    .innerJoin(
      pass,
      and(eq(pass.id, passId), eq(pass.isPass, true), eq(pass.seriesId, events.seriesId)),
    )
    .where(
      and(
        eq(events.isPass, false),
        sql`(${events.cancelledAt} >= (select ${holds.createdAt} from ${holds} where ${holds.id} = ${holdId}) or (${events.cancelledAt} is null and ${lastId} is not null))`,
      ),
    );
};
