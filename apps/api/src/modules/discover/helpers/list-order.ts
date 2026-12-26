import { asc, desc, type SQL, sql } from 'drizzle-orm';
import { DISCOVER_SORT, type DiscoverSort, type RunningPosition } from '@kataar/shared';
import { toTimestamptz } from '@/common/db/event-times.js';
import { cheapestNow } from '@/common/db/on-sale-now.js';
import { events } from '@/common/db/schema/index.js';
import { firstOnSaleAt } from '@/modules/discover/helpers/on-explore.js';
import type { CursorPosition } from '@/modules/discover/types/domain.js';
import type { ListOrder } from '@/modules/discover/types/repositories.js';

export const toListOrder = (
  sort: DiscoverSort,
  lastEvent: CursorPosition | null,
  running: RunningPosition,
  now: Date,
): ListOrder => {
  switch (sort) {
    case DISCOVER_SORT.SOONEST:
      return bySoonest(lastEvent, running);
    case DISCOVER_SORT.PRICE:
      return byPrice(lastEvent, now);
    case DISCOVER_SORT.NEW:
      return byNewest(lastEvent);
  }
};

const bySoonest = (lastEvent: CursorPosition | null, running: RunningPosition): ListOrder => {
  const place = sql`case when ${events.startsAt} < ${toTimestamptz(running.startedBefore)} then ${toTimestamptz(running.standAt)} else ${events.startsAt} end`;
  return {
    value: toMilliseconds(place),
    after:
      lastEvent === null
        ? undefined
        : sql`(${place}, ${events.id}) > (${toTimestamptz(new Date(lastEvent.value))}, ${lastEvent.id})`,
    orderBy: [asc(place), asc(events.id)],
  };
};

const byPrice = (lastEvent: CursorPosition | null, now: Date): ListOrder => {
  const cheapest = cheapestNow(now);
  return {
    value: cheapest,
    after:
      lastEvent === null
        ? undefined
        : sql`(${cheapest}, ${events.startsAt}, ${events.id}) > (${lastEvent.value}, ${toTimestamptz(lastEvent.startsAt)}, ${lastEvent.id})`,
    orderBy: [asc(cheapest), asc(events.startsAt), asc(events.id)],
  };
};

const byNewest = (lastEvent: CursorPosition | null): ListOrder => ({
  value: toMilliseconds(onSaleSince),
  after:
    lastEvent === null
      ? undefined
      : sql`(${onSaleSince}, ${events.id}) < (${toTimestamptz(new Date(lastEvent.value))}, ${lastEvent.id})`,
  orderBy: [desc(onSaleSince), desc(events.id)],
});

/** To the millisecond, which is all that a cursor can say. For a series it is its first date: one more Saturday makes it no news. */
const onSaleSince =
  sql<Date>`date_trunc('milliseconds', coalesce(${firstOnSaleAt}, ${events.createdAt}))`.mapWith(
    events.publishedAt,
  );

const toMilliseconds = (at: SQL) =>
  sql<number>`(extract(epoch from ${at}) * 1000)::bigint`.mapWith(Number);
