import { type SQL, sql, type SQLWrapper } from 'drizzle-orm';
import { eventEnd } from '@/common/db/event-times.js';
import { eventMoves, events } from '@/common/db/schema/index.js';

const moveAfterHold = (column: SQL, order: SQL, eventId: SQLWrapper, holdId: SQLWrapper | string) =>
  sql`(select ${column} from ${eventMoves} where ${eventMoves.eventId} = ${eventId} and ${eventMoves.id} > ${holdId} order by ${eventMoves.id} ${order} limit 1)`;

/** Of the moves of an event after a hold was placed: what its buyer bought for, and the latest one. All null when there is none. */
export const movesSince = (eventId: SQLWrapper, holdId: SQLWrapper | string) => ({
  boughtFor: moveAfterHold(sql`${eventMoves.startsAtBefore}`, sql`asc`, eventId, holdId),
  lastId: moveAfterHold(sql`${eventMoves.id}`, sql`desc`, eventId, holdId),
  lastAt: moveAfterHold(sql`${eventMoves.movedAt}`, sql`desc`, eventId, holdId),
});

/** The latest end an event has ever had. Its money waits for that, or a festival of next month could be moved to this week, paid out, and never take place. */
export const latestEnd =
  sql`greatest(${eventEnd}, (select max(${eventMoves.endsAtBefore}) from ${eventMoves} where ${eventMoves.eventId} = ${events.id}))`.mapWith(
    events.startsAt,
  );
