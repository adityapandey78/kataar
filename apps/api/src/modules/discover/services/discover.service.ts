import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, lt, lte, or, type SQL, sql } from 'drizzle-orm';
import { alsoShownIn, asBuyerPays, cityNamed, dearestWithin, type Discovery, type DiscoveryCounts, type DiscoverSort, type EventCategory, NIGHT_ENDS_HOUR, SECOND_CATEGORY } from '@kataar/shared';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import type { Tx } from '@/common/db/db.js';
import { moment, openingAhead } from '@/common/db/event-times.js';
import { events, organization, posterOf, ticketTypes, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import { BadRequestError } from '@/common/errors/domain-error.js';
import { type Place, readCursor, writeCursor } from '@/modules/discover/domain/cursor.js';
import { whereRunningStands } from '@/modules/discover/domain/running.js';
import { type SearchTerm, searchTerms } from '@/modules/discover/domain/search-terms.js';
import { spellingsOf } from '@/modules/discover/domain/suggested.js';
import { cityKey, hasWord, listed } from '@/modules/discover/helpers/listed.js';
import type { DiscoverQueryDto } from '@/modules/discover/dto/discover-query.dto.js';
import { KeptAnswersService } from '@/modules/discover/services/kept-answers.service.js';
import { PlacesLeftService } from '@/modules/discover/services/places-left.service.js';

/** The organizer's price, without the booking fee. Correlated, so that an event is one row however many prices it has. */
const cheapest = sql<number>`(select min(${ticketTypes.priceMinor}) from ${ticketTypes} where ${ticketTypes.eventId} = ${events.id})`.mapWith(Number);
// One currency per event, so its smallest is simply its currency
const currency = sql<string>`(select min(${ticketTypes.currency}) from ${ticketTypes} where ${ticketTypes.eventId} = ${events.id})`;
/** To the millisecond, which is all that a cursor can say. */
const publishedAt = sql<Date>`date_trunc('milliseconds', coalesce(${events.publishedAt}, ${events.createdAt}))`.mapWith(events.publishedAt);

const NIGHT_MS = NIGHT_ENDS_HOUR * 60 * 60 * 1000;

/** More than we know. Only organizers who make up places could reach it. */
const MOST_CITIES = 300;

@Injectable()
export class DiscoverService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly placesLeft: PlacesLeftService,
    private readonly keptAnswers: KeptAnswersService,
    private readonly storage: MediaStorage,
  ) {}

  find(query: DiscoverQueryDto): Promise<Discovery> {
    const last = query.cursor === undefined ? undefined : readCursor(query.cursor, query.sort);
    if (last === null) throw new BadRequestError('discover.invalid_cursor', 'This cursor belongs to another question. Start again without it');
    return this.keptAnswers.of(query, () => this.search(query, last));
  }

  // ponytail: reads every event that is still to come and matches, to count them and to compare text and prices. Up to about
  // 10,000; after that a table of its own (docs/decisions/phase-5.5.md, D6).
  // ponytail: prices are compared as numbers, which is right while every store sells in one currency.
  private async search({ q, category, type, city, from, to, maxPriceMinor, sort, limit }: DiscoverQueryDto, last: Place | undefined): Promise<Discovery> {
    const now = this.clock.now();
    const since = from === undefined ? undefined : new Date(from);
    const inCity = city === undefined ? undefined : inArray(cityKey, spellingsOf(city));
    const ofKind = and(category && or(eq(events.category, category), inArray(events.type, alsoShownIn(category))), type && eq(events.type, type));
    const others = and(
      listed(now),
      q === undefined ? undefined : isAbout(searchTerms(q)),
      // Last night's party is still on when the day begins, and yet no part of it
      since && or(gte(events.startsAt, since), gt(events.endsAt, new Date(since.getTime() + NIGHT_MS))),
      to === undefined ? undefined : lt(events.startsAt, new Date(to)),
      maxPriceMinor === undefined ? undefined : lte(cheapest, dearestWithin(maxPriceMinor)),
    );
    const orderedAt = last?.now ?? now;
    const { value, after, orderBy } = ordered(sort, last, whereRunningStands(since, orderedAt));

    const { found, counts } = await this.tenantDb.asPublic(async (tx) => {
      // One more than asked for, to know whether there is a next page
      const rows = await tx
        .select({
          id: events.id,
          orgId: events.orgId,
          name: events.name,
          poster: posterOf(events),
          startsAt: events.startsAt,
          endsAt: events.endsAt,
          status: sql<'on_sale'>`${events.status}`,
          category: events.category,
          type: events.type,
          salesOpenAt: openingAhead(now),
          venue: { name: venues.name, city: venues.city, timezone: venues.timezone },
          cheapest: { priceMinor: cheapest, currency },
          store: { name: organization.name, slug: organization.slug },
          // Every section of the venue is on sale, so the venue's capacity is the event's
          capacity: venues.capacity,
          sortedBy: value,
        })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .innerJoin(organization, eq(organization.id, events.orgId))
        .where(and(others, inCity, ofKind, after))
        .orderBy(...orderBy)
        .limit(limit + 1);
      if (last) return { found: rows, counts: null };
      const counted = await count(tx, { others, inCity, ofKind }, { category, type });
      const isKnown = city === undefined || cityNamed(city) !== null || counted.cities.some(({ name }) => name.toLowerCase() === city.toLowerCase());
      if (!isKnown) counted.cities.push(...(await nameOf(tx, and(listed(now), inCity))));
      return { found: rows, counts: counted };
    });

    const page = found.slice(0, limit);
    const left = await this.placesLeft.of(page);
    const end = found.length > limit ? page.at(-1) : undefined;
    return {
      events: page.map(({ orgId: _orgId, capacity: _capacity, sortedBy: _sortedBy, ...event }) => ({ ...event, poster: this.storage.picture(event.poster), cheapest: { ...event.cheapest, priceMinor: asBuyerPays(event.cheapest.priceMinor).priceMinor }, left: left.get(event.id)! })),
      counts,
      nextCursor: end ? writeCursor(sort, { now: orderedAt, value: Number(end.sortedBy), startsAt: end.startsAt, id: end.id }) : null,
      now,
    };
  }
}

/** Every term is found somewhere. */
const isAbout = (terms: SearchTerm[]): SQL | undefined => (terms.length > 0 ? and(...terms.map(isFound)) : sql`false`);

const isFound = ({ text, places, types, categories }: SearchTerm): SQL | undefined =>
  or(
    ...[events.name, venues.name, venues.city, organization.name].map((column) => hasWord(column, text)),
    ...(places.length > 0 ? [inArray(cityKey, places)] : []),
    ...(types.length > 0 ? [inArray(events.type, types)] : []),
    ...(categories.length > 0 ? [inArray(events.category, categories)] : []),
  );

/** Every choice is counted without itself, or a city that is chosen would be the only one left to choose. */
async function count(tx: Tx, { others, inCity, ofKind }: Record<'others' | 'inCity' | 'ofKind', SQL | undefined>, chosen: Pick<DiscoverQueryDto, 'category' | 'type'>): Promise<DiscoveryCounts> {
  const byCity = await tx
    .select({ city: sql<string>`min(${venues.city})`, events: sql<number>`count(*)::int` })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(organization, eq(organization.id, events.orgId))
    .where(and(others, ofKind, isNotNull(venues.city)))
    .groupBy(cityKey)
    .orderBy(sql`count(*) desc`, cityKey)
    .limit(MOST_CITIES);
  const byType = await tx
    .select({ category: events.category, type: events.type, events: sql<number>`count(*)::int` })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(organization, eq(organization.id, events.orgId))
    .where(and(others, inCity))
    .groupBy(events.category, events.type);

  const cities = new Map<string, number>();
  for (const { city, events: more } of byCity) {
    const name = cityNamed(city)?.name ?? city;
    cities.set(name, (cities.get(name) ?? 0) + more);
  }
  const categories = new Map<EventCategory, number>();
  let total = 0;
  for (const { category, type, events: more } of byType) {
    const places = [category, type && SECOND_CATEGORY[type]].filter((place) => !!place);
    for (const place of places) categories.set(place, (categories.get(place) ?? 0) + more);
    if ((!chosen.category || places.includes(chosen.category)) && (!chosen.type || chosen.type === type)) total += more;
  }
  return {
    total,
    cities: fullestFirst(cities).map(([name, number]) => ({ name, events: number })),
    categories: fullestFirst(categories).map(([category, number]) => ({ category, events: number })),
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
