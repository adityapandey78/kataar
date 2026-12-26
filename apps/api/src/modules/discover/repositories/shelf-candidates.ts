import { and, eq, lte, notInArray, type SQL, type SQLWrapper, sql } from 'drizzle-orm';
import {
  LANGUAGE,
  type Language,
  MOST_OF_CITY,
  MOST_OF_ORGANIZER,
  TELLING_DESCRIPTION,
} from '@kataar/shared';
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
import type { CandidateOptions, ShelfList } from '@/modules/discover/types/repositories.js';

/** ponytail: the soonest complete ones that are looked at for a shelf, because the places of each have to be counted. If most of them are sold out or stand on an earlier shelf, it stays shorter than it could be. */
const MAX_CANDIDATES = 20;
/** Of one organizer, or one city, before the limit: else somebody with many events would leave no candidates for the others. Some to spare, for those that are sold out or stand on an earlier shelf. */
const MAX_OF_ONE = 2 * Math.max(MOST_OF_ORGANIZER, MOST_OF_CITY) + 1;

const isComplete = sql<boolean>`(${events.posterId} is not null and length(coalesce(${events.description}, '')) >= ${TELLING_DESCRIPTION} and ${venues.address} is not null)`;
/** Those that have everything first, or a shelf of a large city could miss them behind many that do not. */
const rankWithin = (
  event: { list: SQLWrapper; isComplete: SQLWrapper; startsAt: SQLWrapper; id: SQLWrapper },
  ...groups: SQLWrapper[]
) =>
  sql<number>`row_number() over (partition by ${sql.join([event.list, ...groups], sql`, `)} order by ${event.isComplete} desc, ${event.startsAt}, ${event.id})`;

export type CandidateRow = Awaited<ReturnType<typeof findShelfCandidates>>[number];

/** One question for all shelves, so that the events are read once. `list` is the place in `lists`. */
export const findShelfCandidates = (
  tx: Tx,
  where: SQL | undefined,
  lists: ShelfList[],
  { now, soldOut, limitCities }: CandidateOptions,
) => {
  const fitting = sql`(values ${sql.join(
    lists.map(({ fits }, i) => sql`(${sql.raw(String(i))}, ${fits})`),
    sql`, `,
  )}) as fitting(list, fits)`;
  const list = sql<number>`fitting.list`;
  const matching = tx
    .select({
      id: events.id,
      orgId: events.orgId,
      startsAt: events.startsAt,
      city: cityKey.as('city_key'),
      isComplete: isComplete.as('is_complete'),
      list: list.as('list'),
      nth: nthOfSeries(soldOut, list).as('nth'),
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoinLateral(fitting, sql`fitting.fits`)
    .where(and(isOnExplore(now), where))
    .as('matching');
  const ranked = tx
    .select({
      id: matching.id,
      startsAt: matching.startsAt,
      isComplete: matching.isComplete,
      list: matching.list,
      ofOrganizer: rankWithin(matching, matching.orgId).as('of_organizer'),
      ofCity: rankWithin(matching, matching.city).as('of_city'),
    })
    .from(matching)
    .where(eq(matching.nth, 1))
    .as('ranked');
  const numbered = tx
    .select({
      id: ranked.id,
      list: ranked.list,
      nthOfList: rankWithin(ranked).as('nth_of_list'),
    })
    .from(ranked)
    .where(
      and(
        lte(ranked.ofOrganizer, MAX_OF_ONE),
        limitCities ? lte(ranked.ofCity, MAX_OF_ONE) : undefined,
      ),
    )
    .as('numbered');
  return tx
    .select({ ...cardColumns(now), isComplete, list: numbered.list })
    .from(numbered)
    .innerJoin(events, eq(events.id, numbered.id))
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(organization, eq(organization.id, events.orgId))
    .where(lte(numbered.nthOfList, MAX_CANDIDATES));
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

/** Most events name English or Hindi, so a shelf of those would only be the list again. */
export const findLocalLanguage = async (
  tx: Tx,
  where: SQL | undefined,
): Promise<Language | null> => {
  const language = sql<Language>`spoken.language`;
  const [found] = await tx
    .select({ language })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoinLateral(
      sql`unnest(${events.languages}) as spoken(language)`,
      notInArray(language, [LANGUAGE.ENGLISH, LANGUAGE.HINDI]),
    )
    .where(where)
    .groupBy(language)
    .orderBy(sql`${countOfSeries} desc`, language)
    .limit(1);
  return found?.language ?? null;
};
