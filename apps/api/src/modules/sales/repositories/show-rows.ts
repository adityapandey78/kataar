import { subHours } from 'date-fns';
import { and, asc, desc, eq, ne, not, type SQL, sql } from 'drizzle-orm';
import { EVENT_STATUS, SHOW_LIST, SHOW_OVER_AFTER_HOURS, type ShowListName } from '@kataar/shared';
import { isCancelled, isOver } from '@/common/db/event-times.js';
import { exploreColumns } from '@/common/db/explore-state.js';
import { events, posterOf, venues } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import type { ShowListQuery } from '@/modules/sales/types/repositories.js';

/** Which shows a list has, in which order, and after which one it continues. */
export const showListQuery = (
  when: ShowListName,
  now: Date,
  cursor: string | undefined,
): ShowListQuery => {
  const hasEnded = isOver(subHours(now, SHOW_OVER_AFTER_HOURS));
  const isPublished = ne(events.status, EVENT_STATUS.DRAFT);
  const soonestFirst = [asc(events.startsAt), asc(events.id)];
  const latestFirst = [desc(events.startsAt), desc(events.id)];
  const last = sql`(select last.starts_at, last.id from ${events} last where last.id = ${cursor})`;
  const continueWith = (condition: SQL) => (cursor === undefined ? undefined : condition);
  switch (when) {
    case SHOW_LIST.UPCOMING:
      return {
        condition: and(isPublished, not(hasEnded)),
        afterCursor: continueWith(sql`(${events.startsAt}, ${events.id}) > ${last}`),
        orderBy: soonestFirst,
        nearestFirst: soonestFirst,
      };
    case SHOW_LIST.OVER:
      return {
        condition: and(isPublished, hasEnded),
        afterCursor: continueWith(sql`(${events.startsAt}, ${events.id}) < ${last}`),
        orderBy: latestFirst,
        nearestFirst: latestFirst,
      };
    case SHOW_LIST.DRAFT:
      return {
        condition: eq(events.status, EVENT_STATUS.DRAFT),
        afterCursor: continueWith(sql`${events.id} < ${cursor}`),
        orderBy: [desc(events.id)],
        nearestFirst: soonestFirst,
      };
  }
};

/** One row for each event. */
export const loadShowRows = (tx: Tx, condition: SQL | undefined, orderBy: SQL[], limit: number) =>
  selectShows(tx, sql<string[]>`array[${events.id}::text]`)
    .where(condition)
    .orderBy(...orderBy)
    .limit(limit);

export type FoundShow = Awaited<ReturnType<typeof loadShowRows>>[number];

/** One row for all dates of a series. A pass is no date, so it stays by itself. A cancelled date neither counts nor stands for the others, unless all of them are off. */
export const loadSeriesRows = (
  tx: Tx,
  { condition, afterCursor, orderBy, nearestFirst }: ShowListQuery,
  limit: number,
) => {
  const ofSeries = sql`partition by case when ${events.isPass} then ${events.id} else coalesce(${events.seriesId}, ${events.id}) end`;
  const dates = tx
    .select({
      id: events.id,
      ids: sql<
        string[]
      >`coalesce(array_agg(${events.id}::text) filter (where ${events.cancelledAt} is null) over (${ofSeries}), array[${events.id}::text])`.as(
        'ids',
      ),
      nth: sql<number>`row_number() over (${ofSeries} order by ${sql.join([isCancelled, ...nearestFirst], sql`, `)})`.as(
        'nth',
      ),
    })
    .from(events)
    .where(condition)
    .as('dates');
  return selectShows(tx, dates.ids)
    .innerJoin(dates, and(eq(dates.id, events.id), eq(dates.nth, 1)))
    .where(afterCursor)
    .orderBy(...orderBy)
    .limit(limit);
};

/** `ids` are the events whose numbers are added up in a row. */
const selectShows = (tx: Tx, ids: SQL<string[]> | SQL.Aliased<string[]>) =>
  tx
    .select({
      id: events.id,
      ids,
      seriesId: events.seriesId,
      isPass: events.isPass,
      name: events.name,
      poster: posterOf(events),
      startsAt: events.startsAt,
      endsAt: events.endsAt,
      status: events.status,
      publishedAt: events.publishedAt,
      salesOpenAt: events.salesOpenAt,
      salesEndAt: events.salesEndAt,
      waitingRoom: events.waitingRoom,
      stoppedBecause: events.stoppedBecause,
      cancelledAt: events.cancelledAt,
      explore: exploreColumns,
      venue: { name: venues.name, timezone: venues.timezone },
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .$dynamic();
