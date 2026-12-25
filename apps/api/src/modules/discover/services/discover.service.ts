import { Inject, Injectable } from '@nestjs/common';
import { and, arrayContains, asc, desc, eq, inArray, lte, or, type SQL, sql } from 'drizzle-orm';
import { alsoShownIn, asBuyerPays, cityNamed, dearestWithin, type Discovery, type DiscoveryCounts, type DiscoverSort, type EventCategory, type EventType, type Language, MOST_OF_ORGANIZER, SECOND_CATEGORY } from '@kataar/shared';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { oneRow, type Tx } from '@/common/db/db.js';
import { moment } from '@/common/db/event-times.js';
import { events, organization, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import { BadRequestError } from '@/common/errors/domain-error.js';
import { type Place, readCursor, writeCursor } from '@/modules/discover/domain/cursor.js';
import { daysOfPage } from '@/modules/discover/domain/days.js';
import { whereRunningStands } from '@/modules/discover/domain/running.js';
import { type SearchTerm, searchTerms } from '@/modules/discover/domain/search-terms.js';
import { isSearch, worthKeeping } from '@/modules/discover/domain/worth-keeping.js';
import { spellingsOf } from '@/modules/discover/domain/suggested.js';
import { asCard, cardColumns, cheapest } from '@/modules/discover/helpers/cards.js';
import { cityKey, firstOnSale, hasWord, isOn, listed, nthOfSeries, seriesKey } from '@/modules/discover/helpers/listed.js';
import type { DiscoverQueryDto } from '@/modules/discover/dto/discover-query.dto.js';
import { ChosenDatesService } from '@/modules/discover/services/chosen-dates.service.js';
import { KeptAnswersService } from '@/modules/discover/services/kept-answers.service.js';
import { SearchTally } from '@/modules/discover/services/search-tally.js';

/** When it went on sale, to the millisecond, which is all that a cursor can say. For a series it is its first date: one more Saturday makes it no news. */
const publishedAt = sql<Date>`date_trunc('milliseconds', coalesce(${firstOnSale}, ${events.createdAt}))`.mapWith(events.publishedAt);

/** More than we know. Only organizers who make up places could reach it. */
const MOST_CITIES = 300;

@Injectable()
export class DiscoverService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly chosenDates: ChosenDatesService,
    private readonly keptAnswers: KeptAnswersService,
    private readonly storage: MediaStorage,
    private readonly tally: SearchTally,
  ) {}

  async find(query: DiscoverQueryDto): Promise<Discovery> {
    const last = query.cursor === undefined ? undefined : readCursor(query.cursor, query.sort, this.clock.now());
    if (last === null) throw new BadRequestError('discover.invalid_cursor', 'This cursor belongs to another question. Start again without it');
    const answer = await this.keptAnswers.of(query, () => this.search(query, last));
    if (answer.counts && isSearch(query)) this.tally.note(worthKeeping(query), answer.counts.total);
    return answer;
  }

  // ponytail: reads every event that is still to come and matches, to count them and to compare text and prices. Up to about
  // 10,000; after that a table of its own (docs/decisions/phase-5.5.md, D6).
  // ponytail: prices are compared as numbers, which is right while every store sells in one currency.
  private async search({ q, category, type, city, from, to, maxPriceMinor, language, perDay, sort, limit }: DiscoverQueryDto, last: Place | undefined): Promise<Discovery> {
    const now = this.clock.now();
    // Organizers' prices are kept without the booking fee, and a buyer names the full price
    const dearestMinor = maxPriceMinor === undefined ? undefined : dearestWithin(maxPriceMinor);
    const since = from === undefined ? undefined : new Date(from);
    const inCity = city === undefined ? undefined : inArray(cityKey, spellingsOf(city));
    const ofKind = and(category && or(eq(events.category, category), inArray(events.type, alsoShownIn(category))), type && eq(events.type, type));
    const others = and(
      listed(now),
      q === undefined ? undefined : isAbout(searchTerms(q)),
      isOn(since, to === undefined ? undefined : new Date(to)),
    );
    const asked: Asked = {
      others,
      inCity,
      ofKind,
      inLanguage: language && arrayContains(events.languages, [language]),
      forPrice: dearestMinor === undefined ? undefined : lte(cheapest, dearestMinor),
    };
    const orderedAt = last?.now ?? now;
    const running = whereRunningStands(since, orderedAt);
    const { value, after, orderBy } = ordered(sort, last, running);
    const byDate = sort === 'soonest';

    const find = (tx: Tx, soldOut: string[]) => {
      // One more than asked for, to know whether there is a next page
      const chosen = byDate
        ? chosenByDay(tx, asked, soldOut, { running, perDay, after }).orderBy(...orderBy).limit(limit + 1).as('chosen')
        : chosenFrom(tx, asked, soldOut, after).orderBy(...orderBy).limit(limit + 1).as('chosen');
      return tx
        .select({ ...cardColumns(now), day: chosen.day, ofDay: chosen.ofDay, sortedBy: value })
        .from(chosen)
        .innerJoin(events, eq(events.id, chosen.id))
        .innerJoin(venues, eq(venues.id, events.venueId))
        .innerJoin(organization, eq(organization.id, events.orgId))
        .orderBy(...orderBy);
    };
    const pageOf = <T>(rows: T[]) => rows.slice(0, limit);
    const { answer: found, counted: finished } = await this.chosenDates.of((soldOut) => this.tenantDb.asPublic((tx) => find(tx, soldOut)), pageOf);
    const counts = last ? null : await this.tenantDb.asPublic(async (tx) => {
      const counted = await count(tx, asked, { category, type, dearestMinor });
      const isKnown = city === undefined || cityNamed(city) !== null || counted.cities.some(({ name }) => name.toLowerCase() === city.toLowerCase());
      if (!isKnown) counted.cities.push(...(await nameOf(tx, and(listed(now), inCity))));
      return counted;
    });

    const page = pageOf(found);
    const end = found.length > limit ? page.at(-1) : undefined;
    return {
      events: page.map((event) => asCard(event, finished.get(event.id)!, this.storage)),
      counts,
      days: byDate ? daysOfPage(page) : null,
      nextCursor: end ? writeCursor(sort, { now: orderedAt, value: Number(end.sortedBy), startsAt: end.startsAt, id: end.id }) : null,
      now,
    };
  }
}

/** Every term is found somewhere. */
const isAbout = (terms: SearchTerm[]): SQL | undefined => (terms.length > 0 ? and(...terms.map(isFound)) : sql`false`);

/** The comma keeps the end of one name and the start of the next from being one word group. */
const performersInOne = sql`array_to_string(${events.performerNames}, ', ')`;

const isFound = ({ text, places, types, categories }: SearchTerm): SQL | undefined =>
  or(
    ...[events.name, performersInOne, venues.name, venues.city, organization.name].map((column) => hasWord(column, text)),
    ...(places.length > 0 ? [inArray(cityKey, places)] : []),
    ...(types.length > 0 ? [inArray(events.type, types)] : []),
    ...(categories.length > 0 ? [inArray(events.category, categories)] : []),
  );

/** What was asked for, in parts, because every choice is counted without itself. */
type Asked = Record<'others' | 'inCity' | 'ofKind' | 'inLanguage' | 'forPrice', SQL | undefined>;

const isAsked = ({ others, inCity, ofKind, inLanguage, forPrice }: Asked) => and(others, inCity, ofKind, inLanguage, forPrice);

/** For a list by price or by newest, which has no days. */
function chosenFrom(tx: Tx, asked: Asked, soldOut: string[], after: SQL | undefined) {
  const one = oneOfEach(tx, asked, soldOut);
  return tx
    .select({ id: events.id, day: sql<string | null>`null::text`.as('day'), ofDay: sql<number>`0`.mapWith(Number).as('of_day') })
    .from(one)
    .innerJoin(events, eq(events.id, one.id))
    .where(and(eq(one.nth, 1), after));
}

/** Everything that matches. Of a series only the first in `nth` is listed. */
const oneOfEach = (tx: Tx, asked: Asked, soldOut: string[]) =>
  tx
    .select({ id: events.id, startsAt: events.startsAt, orgId: events.orgId, nth: nthOfSeries(soldOut).as('nth_of_series') })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(organization, eq(organization.id, events.orgId))
    .where(isAsked(asked))
    .as('one');

/** With their days. Of each `perDay` at most, and there everybody has a place before one organizer has a third. */
function chosenByDay(tx: Tx, asked: Asked, soldOut: string[], { running, perDay, after }: { running: ReturnType<typeof whereRunningStands>; perDay: number | undefined; after: SQL | undefined }) {
  const one = oneOfEach(tx, asked, soldOut);
  const day = sql<string | null>`case when ${one.startsAt} >= ${moment(running.since)} then to_char(${one.startsAt} at time zone 'Asia/Kolkata', 'YYYY-MM-DD') end`;
  const matching = tx
    .select({
      id: one.id,
      startsAt: one.startsAt,
      day: day.as('day'),
      ofOrganizer: sql<number>`row_number() over (partition by ${day}, ${one.orgId} order by ${one.startsAt}, ${one.id})`.as('of_organizer'),
    })
    .from(one)
    .where(eq(one.nth, 1))
    .as('matching');
  const numbered = tx
    .select({
      id: matching.id,
      day: matching.day,
      nth: sql<number>`row_number() over (partition by ${matching.day} order by ${matching.ofOrganizer} > ${MOST_OF_ORGANIZER}, ${matching.startsAt}, ${matching.id})`.as('nth'),
      ofDay: sql<number>`count(*) over (partition by ${matching.day})`.mapWith(Number).as('of_day'),
    })
    .from(matching)
    .as('numbered');
  return tx
    .select({ id: numbered.id, day: numbered.day, ofDay: numbered.ofDay })
    .from(numbered)
    .innerJoin(events, eq(events.id, numbered.id))
    .where(and(perDay ? lte(numbered.nth, perDay) : undefined, after));
}

/** Every choice is counted without itself, or a city that is chosen would be the only one left to choose. All of it from one look at the events. */
async function count(tx: Tx, { others, inCity, ofKind, inLanguage }: Asked, chosen: Pick<DiscoverQueryDto, 'category' | 'type'> & { dearestMinor: number | undefined }): Promise<DiscoveryCounts> {
  const holds = (condition: SQL | undefined) => sql<boolean>`coalesce(${condition ?? sql`true`}, false)`;
  const seen = tx.$with('seen').as(
    tx
      .select({
        series: seriesKey.as('series'),
        key: cityKey.as('key'),
        city: sql`${venues.city}`.as('city'),
        category: sql`${events.category}`.as('category'),
        type: sql`${events.type}`.as('type'),
        languages: sql`${events.languages}`.as('languages'),
        price: cheapest.as('price'),
        here: holds(inCity).as('here'),
        fits: holds(ofKind).as('fits'),
        spoken: holds(inLanguage).as('spoken'),
      })
      .from(events)
      .innerJoin(venues, eq(venues.id, events.venueId))
      .innerJoin(organization, eq(organization.id, events.orgId))
      .where(others),
  );
  const affordable = chosen.dearestMinor === undefined ? sql`true` : sql`price <= ${chosen.dearestMinor}`;
  const rowsOf = <T>(query: SQL) => sql<T[]>`(select coalesce(json_agg(found), '[]') from (${query}) found)`;
  const { byCity, byType, byLanguage, prices } = oneRow(
    await tx
      .with(seen)
      .select({
        byCity: rowsOf<{ city: string; events: number }>(
          sql`select min(city) as city, count(distinct series)::int as events from seen where city is not null and fits and spoken and ${affordable} group by key order by count(distinct series) desc, key limit ${MOST_CITIES}`,
        ),
        byType: rowsOf<{ category: EventCategory; type: EventType | null; events: number }>(sql`select category, type, count(distinct series)::int as events from seen where here and spoken and ${affordable} group by category, type`),
        byLanguage: rowsOf<{ language: Language; events: number }>(sql`select language, count(distinct series)::int as events from seen, unnest(languages) language where here and fits and ${affordable} group by 1`),
        prices: rowsOf<{ lowestMinor: number | null; highestMinor: number | null }>(sql`select min(price) as "lowestMinor", max(price) as "highestMinor" from seen where here and fits and spoken`),
      })
      .from(sql`(select 1) one`),
  );
  const [price] = prices;

  const cities = new Map<string, number>();
  for (const { city, events: more } of byCity) {
    const name = cityNamed(city)?.name ?? city;
    cities.set(name, (cities.get(name) ?? 0) + more);
  }
  const categories = new Map<EventCategory, number>();
  const types = new Map<EventType, number>();
  let total = 0;
  for (const { category, type, events: more } of byType) {
    const places = [category, type && SECOND_CATEGORY[type]].filter((place) => !!place);
    for (const place of places) categories.set(place, (categories.get(place) ?? 0) + more);
    if (type) types.set(type, (types.get(type) ?? 0) + more);
    if ((!chosen.category || places.includes(chosen.category)) && (!chosen.type || chosen.type === type)) total += more;
  }
  return {
    total,
    cities: fullestFirst(cities).map(([name, number]) => ({ name, events: number })),
    categories: fullestFirst(categories).map(([category, number]) => ({ category, events: number })),
    types: fullestFirst(types).map(([type, number]) => ({ type, events: number })),
    languages: fullestFirst(new Map(byLanguage.map(({ language: name, events: number }) => [name, number]))).map(([name, number]) => ({ language: name, events: number })),
    prices: price?.lowestMinor == null || price.highestMinor == null ? null : { lowestMinor: asBuyerPays(price.lowestMinor).priceMinor, highestMinor: asBuyerPays(price.highestMinor).priceMinor },
  };
}

/** A place that only its organizers know, when nothing there matches the rest. Whoever asks can then name it without repeating what an address says. */
async function nameOf(tx: Tx, there: SQL | undefined): Promise<DiscoveryCounts['cities']> {
  const [found] = await tx
    .select({ name: sql<string>`${venues.city}` })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(organization, eq(organization.id, events.orgId))
    .where(there)
    .limit(1);
  return found ? [{ name: found.name, events: 0 }] : [];
}

const fullestFirst = <T extends string>(counts: Map<T, number>): [T, number][] => [...counts].toSorted(([a, ofA], [b, ofB]) => ofB - ofA || a.localeCompare(b));

/** The order of a list, by what, and where it continues after an event. */
function ordered(sort: DiscoverSort, last: Place | undefined, running: ReturnType<typeof whereRunningStands>): { value: SQL<number>; after: SQL | undefined; orderBy: SQL[] } {
  switch (sort) {
    case 'soonest': {
      const place = sql`case when ${events.startsAt} < ${moment(running.since)} then ${moment(running.at)} else ${events.startsAt} end`;
      return { value: milliseconds(place), after: last && sql`(${place}, ${events.id}) > (${moment(new Date(last.value))}, ${last.id})`, orderBy: [asc(place), asc(events.id)] };
    }
    case 'price':
      return {
        value: cheapest,
        after: last && sql`(${cheapest}, ${events.startsAt}, ${events.id}) > (${last.value}, ${moment(last.startsAt)}, ${last.id})`,
        orderBy: [asc(cheapest), asc(events.startsAt), asc(events.id)],
      };
    case 'new':
      return { value: milliseconds(publishedAt), after: last && sql`(${publishedAt}, ${events.id}) < (${moment(new Date(last.value))}, ${last.id})`, orderBy: [desc(publishedAt), desc(events.id)] };
  }
}

const milliseconds = (at: SQL) => sql<number>`(extract(epoch from ${at}) * 1000)::bigint`.mapWith(Number);
