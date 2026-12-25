import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  arrayContains,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  lte,
  notInArray,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import {
  toBuyerPrice,
  cityNamed,
  maxOrganizerPriceFor,
  DISCOVER_ERROR,
  DISCOVER_SORT,
  type DiscoverSort,
  type Discovery,
  type DiscoveryCounts,
  EVENT_CATEGORY,
  type EventCategory,
  type EventType,
  FESTIVALS_FOR_MONTHS,
  isListOfOutings,
  type Language,
  MOST_OF_ORGANIZER,
  NIGHT_ENDS_HOUR,
  PLACES_LEFT,
  SETTING,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { oneRow } from '@/common/db/db.js';
import { toTimestamptz } from '@/common/db/event-times.js';
import { cheapestNow } from '@/common/db/on-sale-now.js';
import { capacityOf, events, organization, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { BadRequestError } from '@/common/errors/domain-error.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import { DISCOVER_FILTER, type DiscoverFilter } from '@/modules/discover/constants/filters.js';
import { readCursor, writeCursor } from '@/modules/discover/domain/cursor.js';
import { daysOfPage } from '@/modules/discover/domain/days.js';
import { runningEventsPosition } from '@/modules/discover/domain/running.js';
import { isSearch, toSearchRecord } from '@/modules/discover/domain/search-record.js';
import { searchTerms } from '@/modules/discover/domain/search-terms.js';
import { spellingsOf } from '@/modules/discover/domain/suggested.js';
import type { DiscoverQueryDto } from '@/modules/discover/dto/discover-query.dto.js';
import { asCard, cardColumns } from '@/modules/discover/helpers/cards.js';
import {
  cityKey,
  firstOnSale,
  hasWord,
  isOn,
  isOnExplore,
  nthOfSeries,
  seriesKey,
} from '@/modules/discover/helpers/on-explore.js';
import {
  isForChildren,
  isHeld,
  isOfLevel,
  secondCategory,
  standsIn,
  tellsEnough,
} from '@/modules/discover/helpers/visits.js';
import { ChosenDatesService } from '@/modules/discover/services/chosen-dates.service.js';
import { PlacesLeftService } from '@/modules/discover/services/places-left.service.js';
import { ResponseCache } from '@/modules/discover/services/response-cache.service.js';
import { SearchTally } from '@/modules/discover/services/search-tally.js';
import type { CursorPosition, SearchTerm } from '@/modules/discover/types/domain.js';
import type { Asked } from '@/modules/discover/types/services.js';

/** When it went on sale, to the millisecond, which is all that a cursor can say. For a series it is its first date: one more Saturday makes it no news. */
const publishedAt =
  sql<Date>`date_trunc('milliseconds', coalesce(${firstOnSale}, ${events.createdAt}))`.mapWith(
    events.publishedAt,
  );

/** More than we know. Only organizers who make up places could reach it. */
const MOST_CITIES = 300;

@Injectable()
export class DiscoverService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly chosenDates: ChosenDatesService,
    private readonly responseCache: ResponseCache,
    private readonly placesLeft: PlacesLeftService,
    private readonly storage: MediaStorage,
    private readonly tally: SearchTally,
  ) {}

  async find(query: DiscoverQueryDto): Promise<Discovery> {
    const last =
      query.cursor === undefined
        ? undefined
        : readCursor(query.cursor, query.sort, this.clock.now());
    if (last === null) {
      throw new BadRequestError(
        DISCOVER_ERROR.INVALID_CURSOR,
        'This cursor belongs to another question. Start again without it',
      );
    }
    const answer = await this.responseCache.getOrLoad(query, () => this.search(query, last));
    if (answer.counts && isSearch(query)) {
      this.tally.note(toSearchRecord(query), answer.counts.total);
    }
    return answer;
  }

  // ponytail: reads every event that is still to come and matches, to count them and to compare text and prices. Up to about
  // 10,000; after that a table of its own (docs/decisions/phase-5.5.md, D6).
  // ponytail: prices are compared as numbers, which is right while every store sells in one currency.
  private async search(
    {
      q,
      category,
      type,
      city,
      from,
      to,
      maxPriceMinor,
      language,
      setting,
      forChildren,
      level,
      picked,
      perDay,
      sort,
      limit,
    }: DiscoverQueryDto,
    last: CursorPosition | undefined,
  ): Promise<Discovery> {
    const now = this.clock.now();
    // Organizers' prices are kept without the booking fee, and a buyer names the full price
    const dearestMinor =
      maxPriceMinor === undefined ? undefined : maxOrganizerPriceFor(maxPriceMinor);
    const since = from === undefined ? undefined : new Date(from);
    const inCity = city === undefined ? undefined : inArray(cityKey, spellingsOf(city));
    const ofKind = and(
      category && standsIn(category),
      type && eq(events.type, type),
      isListOfOutings({ category, type }) ? tellsEnough : undefined,
    );
    const anyDay = and(
      isOnExplore(now),
      q === undefined ? undefined : isAbout(searchTerms(q)),
      picked &&
        and(isNotNull(events.pickedAt), notInArray(events.id, await this.soldOutPicks(now))),
    );
    const asked: Asked = {
      others: and(anyDay, isOn(since, to === undefined ? undefined : new Date(to))),
      inCity,
      ofKind,
      inLanguage: language && arrayContains(events.languages, [language]),
      inSetting: setting && isHeld(setting),
      forTheYoung: forChildren && isForChildren,
      ofLevel: level && isOfLevel(level),
      forPrice: dearestMinor === undefined ? undefined : lte(cheapestNow(now), dearestMinor),
    };
    const orderedAt = last?.now ?? now;
    const running = runningEventsPosition(since, orderedAt);
    const { value, after, orderBy } = ordered(sort, last, running, cheapestNow(now));
    const byDate = sort === DISCOVER_SORT.SOONEST;

    const find = (tx: Tx, soldOut: string[]) => {
      // One more than asked for, to know whether there is a next page
      const chosen = byDate
        ? chosenByDay(tx, asked, soldOut, { running, perDay, after })
            .orderBy(...orderBy)
            .limit(limit + 1)
            .as('chosen')
        : chosenFrom(tx, asked, soldOut, after)
            .orderBy(...orderBy)
            .limit(limit + 1)
            .as('chosen');
      return tx
        .select({ ...cardColumns(now), day: chosen.day, ofDay: chosen.ofDay, sortedBy: value })
        .from(chosen)
        .innerJoin(events, eq(events.id, chosen.id))
        .innerJoin(venues, eq(venues.id, events.venueId))
        .innerJoin(organization, eq(organization.id, events.orgId))
        .orderBy(...orderBy);
    };
    const pageOf = <T>(rows: T[]) => rows.slice(0, limit);
    const { answer: found, counted: finished } = await this.chosenDates.chooseDates(
      (soldOut) => this.tenantDb.asPublic((tx) => find(tx, soldOut)),
      pageOf,
    );
    const counts = last
      ? null
      : await this.tenantDb.asPublic(async (tx) => {
          const counted = await count(tx, asked, { category, type }, now);
          const isKnown =
            city === undefined ||
            cityNamed(city) !== null ||
            counted.cities.some(({ name }) => name.toLowerCase() === city.toLowerCase());
          if (!isKnown) {
            counted.cities.push(...(await nameOf(tx, and(isOnExplore(now), inCity))));
          }
          return category === EVENT_CATEGORY.FESTIVAL
            ? { ...counted, months: await monthsOf(tx, now, isAsked({ ...asked, others: anyDay })) }
            : counted;
        });

    const page = pageOf(found);
    const end = found.length > limit ? page.at(-1) : undefined;
    return {
      events: page.map((event) => ({
        ...asCard(event, finished.get(event.id)!, this.storage),
        ...(category === EVENT_CATEGORY.FESTIVAL && event.seriesId
          ? { dates: finished.get(event.id)!.days }
          : {}),
      })),
      counts,
      days: byDate ? daysOfPage(page) : null,
      nextCursor: end
        ? writeCursor(sort, {
            now: orderedAt,
            value: Number(end.sortedBy),
            startsAt: end.startsAt,
            id: end.id,
          })
        : null,
      now,
    };
  }

  /**
   * What was picked and has sold out is no advice any more, so it is neither listed nor counted.
   * ponytail: counts the places of every pick in India, which one person made by hand. With hundreds of them, only of the city that was asked for.
   */
  private async soldOutPicks(now: Date): Promise<string[]> {
    const picks = await this.tenantDb.asPublic((tx) =>
      tx
        .select({ id: events.id, orgId: events.orgId, capacity: capacityOf })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .where(and(isOnExplore(now), isNotNull(events.pickedAt))),
    );
    const left = await this.placesLeft.countPlacesLeft(picks);
    return picks.filter(({ id }) => left.get(id) === PLACES_LEFT.NONE).map(({ id }) => id);
  }
}

/** Every term is found somewhere. */
const isAbout = (terms: SearchTerm[]): SQL | undefined =>
  terms.length > 0 ? and(...terms.map(isFound)) : sql`false`;

/** The comma keeps the end of one name and the start of the next from being one word group. */
const performersInOne = sql`array_to_string(${events.performerNames}, ', ')`;

const isFound = ({ text, places, types, categories }: SearchTerm): SQL | undefined =>
  or(
    ...[events.name, performersInOne, venues.name, venues.city, organization.name].map((column) =>
      hasWord(column, text),
    ),
    ...(places.length > 0 ? [inArray(cityKey, places)] : []),
    ...(types.length > 0 ? [inArray(events.type, types)] : []),
    ...(categories.length > 0 ? [inArray(events.category, categories)] : []),
  );

const isAsked = (asked: Asked) => and(...Object.values(asked));

/** For a list by price or by newest, which has no days. */
const chosenFrom = (tx: Tx, asked: Asked, soldOut: string[], after: SQL | undefined) => {
  const one = matchingEvents(tx, asked, soldOut);
  return tx
    .select({
      id: events.id,
      day: sql<string | null>`null::text`.as('day'),
      ofDay: sql<number>`0`.mapWith(Number).as('of_day'),
    })
    .from(one)
    .innerJoin(events, eq(events.id, one.id))
    .where(and(eq(one.nth, 1), after));
};

/** Everything that matches. Of a series only the first in `nth` is listed. */
const matchingEvents = (tx: Tx, asked: Asked, soldOut: string[]) =>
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
    .where(isAsked(asked))
    .as('one');

/** With their days. Of each `perDay` at most, and there everybody has a place before one organizer has a third. */
const chosenByDay = (
  tx: Tx,
  asked: Asked,
  soldOut: string[],
  {
    running,
    perDay,
    after,
  }: {
    running: ReturnType<typeof runningEventsPosition>;
    perDay: number | undefined;
    after: SQL | undefined;
  },
) => {
  const one = matchingEvents(tx, asked, soldOut);
  const day = sql<
    string | null
  >`case when ${one.startsAt} >= ${toTimestamptz(running.since)} then to_char(${one.startsAt} at time zone 'Asia/Kolkata', 'YYYY-MM-DD') end`;
  const matching = tx
    .select({
      id: one.id,
      startsAt: one.startsAt,
      day: day.as('day'),
      ofOrganizer:
        sql<number>`row_number() over (partition by ${day}, ${one.orgId} order by ${one.startsAt}, ${one.id})`.as(
          'of_organizer',
        ),
    })
    .from(one)
    .where(eq(one.nth, 1))
    .as('matching');
  const numbered = tx
    .select({
      id: matching.id,
      day: matching.day,
      nth: sql<number>`row_number() over (partition by ${matching.day} order by ${matching.ofOrganizer} > ${MOST_OF_ORGANIZER}, ${matching.startsAt}, ${matching.id})`.as(
        'nth',
      ),
      ofDay: sql<number>`count(*) over (partition by ${matching.day})`.mapWith(Number).as('of_day'),
    })
    .from(matching)
    .as('numbered');
  return tx
    .select({ id: numbered.id, day: numbered.day, ofDay: numbered.ofDay })
    .from(numbered)
    .innerJoin(events, eq(events.id, numbered.id))
    .where(and(perDay ? lte(numbered.nth, perDay) : undefined, after));
};

const rowsOf = <T>(query: SQL) =>
  sql<T[]>`(select coalesce(json_agg(found), '[]') from (${query}) found)`;

/** Every choice is counted without itself, or a city that is chosen would be the only one left to choose. All of it from one look at the events. */
const count = async (
  tx: Tx,
  { others, ...choices }: Asked,
  chosen: Pick<DiscoverQueryDto, 'category' | 'type'>,
  now: Date,
): Promise<DiscoveryCounts> => {
  const holds = (condition: SQL | undefined) =>
    sql<boolean>`coalesce(${condition ?? sql`true`}, false)`;
  const chosenOnes = Object.entries(choices).filter(([, condition]) => condition !== undefined) as [
    DiscoverFilter,
    SQL,
  ][];
  const seen = tx.$with('seen').as(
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
        tellsEnough: tellsEnough.as('tells_enough'),
        indoors: holds(isHeld(SETTING.INDOORS)).as('indoors'),
        outdoors: holds(isHeld(SETTING.OUTDOORS)).as('outdoors'),
        children: isForChildren.as('children'),
        // By our own names for them, never by what somebody sent
        ...Object.fromEntries(
          chosenOnes.map(([choice, condition]) => [choice, holds(condition).as(choice)]),
        ),
      })
      .from(events)
      .innerJoin(venues, eq(venues.id, events.venueId))
      .innerJoin(organization, eq(organization.id, events.orgId))
      .where(others),
  );
  const without = (left?: DiscoverFilter) =>
    sql.join(
      [
        sql`true`,
        ...chosenOnes.flatMap(([choice]) => (choice === left ? [] : [sql.identifier(choice)])),
      ],
      sql` and `,
    );
  /** A series counts once, whatever its dates say. `outings`: as many of them stand in a list of outings. */
  const countedBy = <Kind extends string>(what: SQL, among: SQL) =>
    rowsOf<{ kind: Kind; events: number; outings: number }>(
      sql`select kind, count(*)::int as events, count(*) filter (where ready)::int as outings
        from (select ${what} as kind, bool_or(tells_enough) as ready from ${among} where ${without(DISCOVER_FILTER.OF_KIND)} group by 1, series) one where kind is not null group by kind`,
    );
  const { total, byCity, byCategory, byType, byLanguage, visits, prices } = oneRow(
    await tx
      .with(seen)
      .select({
        byCity: rowsOf<{ city: string; events: number }>(
          sql`select min(city) as city, count(distinct series)::int as events from seen where city is not null and ${without(DISCOVER_FILTER.IN_CITY)} group by key order by count(distinct series) desc, key limit ${MOST_CITIES}`,
        ),
        total: sql<number>`(select count(*)::int from (select distinct series from seen where ${without()}) one)`,
        byCategory: countedBy<EventCategory>(
          sql`place`,
          sql`seen, unnest(array[category::text, second]) place`,
        ),
        byType: countedBy<EventType>(sql`type`, sql`seen`),
        byLanguage: rowsOf<{ language: Language; events: number }>(
          sql`select language, count(distinct series)::int as events from seen, unnest(languages) language where ${without(DISCOVER_FILTER.IN_LANGUAGE)} group by 1`,
        ),
        visits: rowsOf<{ indoors: number; outdoors: number; forChildren: number }>(
          sql`select count(distinct series) filter (where indoors and ${without(DISCOVER_FILTER.IN_SETTING)})::int as indoors, count(distinct series) filter (where outdoors and ${without(DISCOVER_FILTER.IN_SETTING)})::int as outdoors,
            count(distinct series) filter (where children and ${without(DISCOVER_FILTER.FOR_THE_YOUNG)})::int as "forChildren" from seen`,
        ),
        prices: rowsOf<{ lowestMinor: number | null; highestMinor: number | null }>(
          sql`select min(price) as "lowestMinor", max(price) as "highestMinor" from seen where ${without(DISCOVER_FILTER.FOR_PRICE)}`,
        ),
      })
      .from(sql`(select 1) one`),
  );
  const [price] = prices;
  const { indoors, outdoors, forChildren } = visits[0]!;

  const cities = new Map<string, number>();
  for (const { city, events: more } of byCity) {
    const name = cityNamed(city)?.name ?? city;
    cities.set(name, (cities.get(name) ?? 0) + more);
  }
  // A type is counted as the list shows it that a press on it leads to
  const isOfOutings = (type: EventType) =>
    isListOfOutings({ type }) || chosen.category === EVENT_CATEGORY.OUTDOORS;
  const categories = byCategory.map(({ kind, events: all, outings }): [EventCategory, number] => [
    kind,
    isListOfOutings({ category: kind }) ? outings : all,
  ]);
  const types = byType.map(({ kind, events: all, outings }): [EventType, number] => [
    kind,
    isOfOutings(kind) ? outings : all,
  ]);
  return {
    total,
    cities: fullestFirst(cities).map(([name, number]) => ({ name, events: number })),
    categories: fullestFirst(categories.filter(isSome)).map(([category, number]) => ({
      category,
      events: number,
    })),
    types: fullestFirst(types.filter(isSome)).map(([type, number]) => ({ type, events: number })),
    languages: fullestFirst(
      byLanguage.map(({ language: name, events: number }) => [name, number]),
    ).map(([name, number]) => ({ language: name, events: number })),
    settings: (
      [
        ['indoors', indoors],
        ['outdoors', outdoors],
      ] as const
    ).flatMap(([setting, number]) => (number > 0 ? [{ setting, events: number }] : [])),
    forChildren,
    months: [],
    prices:
      price?.lowestMinor == null || price.highestMinor == null
        ? null
        : {
            lowestMinor: toBuyerPrice(price.lowestMinor).priceMinor,
            highestMinor: toBuyerPrice(price.highestMinor).priceMinor,
          },
  };
};

/** In which months people can go, with one that runs over the end of a month in both. */
const monthsOf = async (
  tx: Tx,
  now: Date,
  where: SQL | undefined,
): Promise<DiscoveryCounts['months']> => {
  const inIndia = (at: SQL) => sql`date_trunc('month', ${at} at time zone 'Asia/Kolkata')`;
  const seen = tx.$with('seen').as(
    tx
      .select({
        series: seriesKey.as('series'),
        first: inIndia(sql`greatest(${events.startsAt}, ${toTimestamptz(now)})`).as('first'),
        // Its last night is over when the next morning comes. On the first of a month that is before `first`
        last: inIndia(
          sql`greatest(${events.startsAt}, ${events.endsAt} - make_interval(hours => ${NIGHT_ENDS_HOUR}))`,
        ).as('last'),
      })
      .from(events)
      .innerJoin(venues, eq(venues.id, events.venueId))
      .innerJoin(organization, eq(organization.id, events.orgId))
      .where(where),
  );
  const { all, months } = oneRow(
    await tx
      .with(seen)
      .select({
        all: sql<number>`(select count(distinct series)::int from seen)`,
        months: rowsOf<{ month: string; events: number }>(
          sql`select to_char(month, 'YYYY-MM') as month, count(distinct series)::int as events from seen, generate_series(first, greatest(first, last), interval '1 month') month group by 1 order by 1`,
        ),
      })
      .from(sql`(select 1) one`),
  );
  return all < FESTIVALS_FOR_MONTHS ? [] : months;
};

/** A place that only its organizers know, when nothing there matches the rest. Whoever asks can then name it without repeating what an address says. */
const nameOf = async (tx: Tx, there: SQL | undefined): Promise<DiscoveryCounts['cities']> => {
  const [found] = await tx
    .select({ name: sql<string>`${venues.city}` })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(organization, eq(organization.id, events.orgId))
    .where(there)
    .limit(1);
  return found ? [{ name: found.name, events: 0 }] : [];
};

const isSome = ([, number]: [string, number]) => number > 0;
const fullestFirst = <T extends string>(counts: Iterable<[T, number]>): [T, number][] =>
  [...counts].toSorted(([a, ofA], [b, ofB]) => ofB - ofA || a.localeCompare(b));

/** The order of a list, by what, and where it continues after an event. */
const ordered = (
  sort: DiscoverSort,
  last: CursorPosition | undefined,
  running: ReturnType<typeof runningEventsPosition>,
  cheapest: SQL<number>,
): { value: SQL<number>; after: SQL | undefined; orderBy: SQL[] } => {
  switch (sort) {
    case DISCOVER_SORT.SOONEST: {
      const place = sql`case when ${events.startsAt} < ${toTimestamptz(running.since)} then ${toTimestamptz(running.at)} else ${events.startsAt} end`;
      return {
        value: milliseconds(place),
        after:
          last &&
          sql`(${place}, ${events.id}) > (${toTimestamptz(new Date(last.value))}, ${last.id})`,
        orderBy: [asc(place), asc(events.id)],
      };
    }
    case DISCOVER_SORT.PRICE:
      return {
        value: cheapest,
        after:
          last &&
          sql`(${cheapest}, ${events.startsAt}, ${events.id}) > (${last.value}, ${toTimestamptz(last.startsAt)}, ${last.id})`,
        orderBy: [asc(cheapest), asc(events.startsAt), asc(events.id)],
      };
    case DISCOVER_SORT.NEW:
      return {
        value: milliseconds(publishedAt),
        after:
          last &&
          sql`(${publishedAt}, ${events.id}) < (${toTimestamptz(new Date(last.value))}, ${last.id})`,
        orderBy: [desc(publishedAt), desc(events.id)],
      };
  }
};

const milliseconds = (at: SQL) =>
  sql<number>`(extract(epoch from ${at}) * 1000)::bigint`.mapWith(Number);
