import { and, eq, lte, type SQL, type SQLWrapper, sql } from 'drizzle-orm';
import { MOST_OF_CITY, MOST_OF_ORGANIZER, TELLING_DESCRIPTION } from '@kataar/shared';
import { events, organization, venues } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import { cardColumns } from '@/modules/discover/helpers/cards.js';
import {
  cityKey,
  countOfSeries,
  isOnExplore,
  nthOfSeries,
  seriesKey,
} from '@/modules/discover/helpers/on-explore.js';

/** ponytail: the soonest complete ones that are looked at for a shelf, because the places of each have to be counted. If most of them are sold out, a shelf stays shorter than it could be. */
const MAX_CANDIDATES = 20;
/** Of one organizer, or one city, before the limit: else somebody with many events would leave no candidates for the others. One to spare, for when another is sold out. */
const MAX_OF_ONE = Math.max(MOST_OF_ORGANIZER, MOST_OF_CITY) + 1;

/** Name, poster, what happens, and where: enough to know what one is going to. */
const isComplete = sql<boolean>`(${events.posterId} is not null and length(coalesce(${events.description}, '')) >= ${TELLING_DESCRIPTION} and ${venues.address} is not null)`;
/** Those that have everything first, or a shelf of a large city could miss them behind many that do not. */
const bestFirst = sql`${isComplete} desc, ${events.startsAt}, ${events.id}`;
const rankWithin = (group: SQLWrapper) =>
  sql<number>`row_number() over (partition by ${group} order by ${bestFirst})`;

export type CandidateRow = Awaited<ReturnType<typeof findShelfCandidates>>[number];

/** `limitCities`: for a shelf that is about more than one city. */
export const findShelfCandidates = (
  tx: Tx,
  where: SQL | undefined,
  { now, soldOut, limitCities }: { now: Date; soldOut: string[]; limitCities: boolean },
) => {
  const matching = tx
    .select({ id: events.id, nth: nthOfSeries(soldOut).as('nth') })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(and(isOnExplore(now), where))
    .as('one');
  const ranked = tx
    .select({
      id: events.id,
      ofOrganizer: rankWithin(events.orgId).as('of_organizer'),
      ofCity: rankWithin(cityKey).as('of_city'),
    })
    .from(matching)
    .innerJoin(events, eq(events.id, matching.id))
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(eq(matching.nth, 1))
    .as('ranked');
  return tx
    .select({ ...cardColumns(now), isComplete })
    .from(ranked)
    .innerJoin(events, eq(events.id, ranked.id))
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(organization, eq(organization.id, events.orgId))
    .where(
      and(
        lte(ranked.ofOrganizer, MAX_OF_ONE),
        limitCities ? lte(ranked.ofCity, MAX_OF_ONE) : undefined,
      ),
    )
    .orderBy(bestFirst)
    .limit(MAX_CANDIDATES);
};

export const countForShelves = async (
  tx: Tx,
  where: SQL | undefined,
  isAtWeekend: SQL | undefined,
): Promise<{ total: number; weekendTotal: number }> => {
  const [counts] = await tx
    .select({
      total: countOfSeries,
      weekendTotal: sql<number>`(count(distinct ${seriesKey}) filter (where ${isAtWeekend}))::int`,
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(where);
  return counts!;
};
