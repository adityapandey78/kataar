import { and, eq, type SQL, sql } from 'drizzle-orm';
import {
  type DiscoveryCounts,
  type EventCategory,
  type EventType,
  FESTIVALS_FOR_MONTHS,
  type Language,
  NIGHT_ENDS_HOUR,
  SETTING,
} from '@kataar/shared';
import { oneRow } from '@/common/db/db.js';
import { toTimestamptz } from '@/common/db/event-times.js';
import { cheapestNow } from '@/common/db/on-sale-now.js';
import { events, organization, venues } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import { DISCOVER_FILTER, type DiscoverFilter } from '@/modules/discover/constants/filters.js';
import { cityKey, isOnExplore, seriesKey } from '@/modules/discover/helpers/on-explore.js';
import { matchesAll } from '@/modules/discover/helpers/search-conditions.js';
import {
  hasOutingDetails,
  isForChildren,
  isInSetting,
  secondCategory,
} from '@/modules/discover/helpers/visits.js';
import type { ChoiceCounts, KindCount } from '@/modules/discover/types/domain.js';
import type { UsedFilter } from '@/modules/discover/types/repositories.js';
import type { SearchConditions } from '@/modules/discover/types/services.js';

/** More than we know. Only organizers who make up places could reach it. */
const MAX_CITIES = 300;

/** Every choice is counted without its own filter, or a city that is chosen would be the only one left to choose. All of it from one look at the events. */
export const countChoices = async (
  tx: Tx,
  conditions: SearchConditions,
  now: Date,
): Promise<ChoiceCounts> => {
  const used = usedFilters(conditions);
  const seen = tx.$with('seen').as(eventsWithChoices(tx, conditions, used, now));

  const matches = (leftOut?: DiscoverFilter) =>
    sql.join(
      [
        sql`true`,
        ...used.flatMap(([filter]) => (filter === leftOut ? [] : [sql.identifier(filter)])),
      ],
      sql` and `,
    );
  const countByKind = <Kind extends string>(kind: SQL, from: SQL) =>
    rowsAsJson<KindCount<Kind>>(
      sql`select kind, count(*)::int as events, count(*) filter (where ready)::int as outings
        from (select ${kind} as kind, bool_or(tells_enough) as ready from ${from} where ${matches(DISCOVER_FILTER.OF_KIND)} group by 1, series) one where kind is not null group by kind`,
    );

  const { visits, prices, ...counts } = oneRow(
    await tx
      .with(seen)
      .select({
        byCity: rowsAsJson<{ city: string; events: number }>(
          sql`select min(city) as city, count(distinct series)::int as events from seen where city is not null and ${matches(DISCOVER_FILTER.IN_CITY)} group by key order by count(distinct series) desc, key limit ${MAX_CITIES}`,
        ),
        total: sql<number>`(select count(*)::int from (select distinct series from seen where ${matches()}) one)`,
        byCategory: countByKind<EventCategory>(
          sql`place`,
          sql`seen, unnest(array[category::text, second]) place`,
        ),
        byType: countByKind<EventType>(sql`type`, sql`seen`),
        byLanguage: rowsAsJson<{ language: Language; events: number }>(
          sql`select language, count(distinct series)::int as events from seen, unnest(languages) language where ${matches(DISCOVER_FILTER.IN_LANGUAGE)} group by 1`,
        ),
        visits: rowsAsJson<ChoiceCounts['visits']>(
          sql`select count(distinct series) filter (where indoors and ${matches(DISCOVER_FILTER.IN_SETTING)})::int as indoors, count(distinct series) filter (where outdoors and ${matches(DISCOVER_FILTER.IN_SETTING)})::int as outdoors,
            count(distinct series) filter (where children and ${matches(DISCOVER_FILTER.FOR_THE_YOUNG)})::int as "forChildren" from seen`,
        ),
        prices: rowsAsJson<ChoiceCounts['prices']>(
          sql`select min(price) as "lowestMinor", max(price) as "highestMinor" from seen where ${matches(DISCOVER_FILTER.FOR_PRICE)}`,
        ),
      })
      .from(sql`(select 1) one`),
  );
  return { ...counts, visits: oneRow(visits), prices: oneRow(prices) };
};

const usedFilters = ({ filters }: SearchConditions) =>
  Object.entries(filters).filter(([, condition]) => condition !== undefined) as UsedFilter[];

/** All events that match apart from the filters: what can be chosen about each, and for every filter that is used whether it fits. */
const eventsWithChoices = (
  tx: Tx,
  { always, inPeriod }: SearchConditions,
  used: UsedFilter[],
  now: Date,
) =>
  tx
    .select({
      series: seriesKey.as('series'),
      key: cityKey.as('key'),
      city: sql`${venues.city}`.as('city'),
      category: sql`${events.category}`.as('category'),
      second: secondCategory.as('second'),
      type: sql`${events.type}`.as('type'),
      languages: sql`${events.languages}`.as('languages'),
      price: cheapestNow(now).as('price'),
      tellsEnough: hasOutingDetails.as('tells_enough'),
      indoors: orFalse(isInSetting(SETTING.INDOORS)).as('indoors'),
      outdoors: orFalse(isInSetting(SETTING.OUTDOORS)).as('outdoors'),
      children: isForChildren.as('children'),
      // By our own names for them, never by what somebody sent
      ...Object.fromEntries(
        used.map(([filter, condition]) => [filter, orFalse(condition).as(filter)]),
      ),
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(organization, eq(organization.id, events.orgId))
    .where(and(always, inPeriod));

const orFalse = (condition: SQL | undefined) =>
  sql<boolean>`coalesce(${condition ?? sql`true`}, false)`;

/** The rows of a query in one value, so that several can stand in one select. */
const rowsAsJson = <Row>(query: SQL) =>
  sql<Row[]>`(select coalesce(json_agg(found), '[]') from (${query}) found)`;

const monthInIndia = (at: SQL) => sql`date_trunc('month', ${at} at time zone 'Asia/Kolkata')`;

/** In which months people can go, with one that runs over the end of a month in both. None when there are too few to stand by month. */
export const countByMonth = async (
  tx: Tx,
  conditions: SearchConditions,
  now: Date,
): Promise<DiscoveryCounts['months']> => {
  const seen = tx.$with('seen').as(
    tx
      .select({
        series: seriesKey.as('series'),
        first: monthInIndia(sql`greatest(${events.startsAt}, ${toTimestamptz(now)})`).as('first'),
        // Its last night is over when the next morning comes. On the first of a month that is before `first`
        last: monthInIndia(
          sql`greatest(${events.startsAt}, ${events.endsAt} - make_interval(hours => ${NIGHT_ENDS_HOUR}))`,
        ).as('last'),
      })
      .from(events)
      .innerJoin(venues, eq(venues.id, events.venueId))
      .innerJoin(organization, eq(organization.id, events.orgId))
      .where(matchesAll(conditions)),
  );
  const { total, months } = oneRow(
    await tx
      .with(seen)
      .select({
        total: sql<number>`(select count(distinct series)::int from seen)`,
        months: rowsAsJson<{ month: string; events: number }>(
          sql`select to_char(month, 'YYYY-MM') as month, count(distinct series)::int as events from seen, generate_series(first, greatest(first, last), interval '1 month') month group by 1 order by 1`,
        ),
      })
      .from(sql`(select 1) one`),
  );
  return total < FESTIVALS_FOR_MONTHS ? [] : months;
};

/** What its organizers call a city, if anything at all is on there. */
export const findCityName = async (
  tx: Tx,
  inCity: SQL | undefined,
  now: Date,
): Promise<string | null> => {
  const [found] = await tx
    .select({ name: sql<string>`${venues.city}` })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(organization, eq(organization.id, events.orgId))
    .where(and(isOnExplore(now), inCity))
    .limit(1);
  return found?.name ?? null;
};
