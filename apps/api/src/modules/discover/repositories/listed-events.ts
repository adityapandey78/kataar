import { and, eq, lte, type SQL, sql } from 'drizzle-orm';
import { DISCOVER_SORT, MOST_OF_ORGANIZER } from '@kataar/shared';
import { toTimestamptz } from '@/common/db/event-times.js';
import { events, organization, venues } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import { runningEventsPosition } from '@/modules/discover/domain/running.js';
import { cardColumns } from '@/modules/discover/helpers/cards.js';
import { toListOrder } from '@/modules/discover/helpers/list-order.js';
import { nthOfSeries } from '@/modules/discover/helpers/on-explore.js';
import { matchesAll } from '@/modules/discover/helpers/search-conditions.js';
import type { DayOptions, PageRequest } from '@/modules/discover/types/repositories.js';

/** The events of a page in their order, and one more if another page follows. */
export const findListedEvents = (
  tx: Tx,
  { query, conditions, lastEvent, now, soldOut }: PageRequest,
) => {
  const running = runningEventsPosition(
    query.from === undefined ? undefined : new Date(query.from),
    lastEvent?.now ?? now,
  );
  const { value, after, orderBy } = toListOrder(query.sort, lastEvent, running, now);
  const matching = matchingEvents(tx, matchesAll(conditions), soldOut);
  const chosen = (
    query.sort === DISCOVER_SORT.SOONEST
      ? chooseByDay(tx, matching, after, { running, perDay: query.perDay })
      : chooseWithoutDays(tx, matching, after)
  )
    .orderBy(...orderBy)
    .limit(query.limit + 1)
    .as('chosen');
  return tx
    .select({ ...cardColumns(now), day: chosen.day, ofDay: chosen.ofDay, sortedBy: value })
    .from(chosen)
    .innerJoin(events, eq(events.id, chosen.id))
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(organization, eq(organization.id, events.orgId))
    .orderBy(...orderBy);
};

/** All dates that match. Of a series only the first in `nth` is listed. */
const matchingEvents = (tx: Tx, matches: SQL | undefined, soldOut: string[]) =>
  tx
    .select({
      id: events.id,
      startsAt: events.startsAt,
      orgId: events.orgId,
      nth: nthOfSeries(soldOut).as('nth_of_series'),
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(organization, eq(organization.id, events.orgId))
    .where(matches)
    .as('one');

type MatchingEvents = ReturnType<typeof matchingEvents>;

/** For a list by price or by newest. */
const chooseWithoutDays = (tx: Tx, matching: MatchingEvents, after: SQL | undefined) =>
  tx
    .select({
      id: events.id,
      day: sql<string | null>`null::text`.as('day'),
      ofDay: sql<number>`0`.mapWith(Number).as('of_day'),
    })
    .from(matching)
    .innerJoin(events, eq(events.id, matching.id))
    .where(and(eq(matching.nth, 1), after));

/** Of each day `perDay` at most, and there everybody has a place before one organizer has a third. */
const chooseByDay = (
  tx: Tx,
  matching: MatchingEvents,
  after: SQL | undefined,
  { running, perDay }: DayOptions,
) => {
  const day = sql<
    string | null
  >`case when ${matching.startsAt} >= ${toTimestamptz(running.startedBefore)} then to_char(${matching.startsAt} at time zone 'Asia/Kolkata', 'YYYY-MM-DD') end`;
  const byOrganizer = tx
    .select({
      id: matching.id,
      startsAt: matching.startsAt,
      day: day.as('day'),
      ofOrganizer:
        sql<number>`row_number() over (partition by ${day}, ${matching.orgId} order by ${matching.startsAt}, ${matching.id})`.as(
          'of_organizer',
        ),
    })
    .from(matching)
    .where(eq(matching.nth, 1))
    .as('matching');
  const numbered = tx
    .select({
      id: byOrganizer.id,
      day: byOrganizer.day,
      nth: sql<number>`row_number() over (partition by ${byOrganizer.day} order by ${byOrganizer.ofOrganizer} > ${MOST_OF_ORGANIZER}, ${byOrganizer.startsAt}, ${byOrganizer.id})`.as(
        'nth',
      ),
      ofDay: sql<number>`count(*) over (partition by ${byOrganizer.day})`
        .mapWith(Number)
        .as('of_day'),
    })
    .from(byOrganizer)
    .as('numbered');
  return tx
    .select({ id: numbered.id, day: numbered.day, ofDay: numbered.ofDay })
    .from(numbered)
    .innerJoin(events, eq(events.id, numbered.id))
    .where(and(perDay ? lte(numbered.nth, perDay) : undefined, after));
};
