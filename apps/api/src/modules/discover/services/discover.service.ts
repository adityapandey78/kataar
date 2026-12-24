import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gt, gte, inArray, isNotNull, lt, lte, or, type SQL, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { alsoShownIn, type Discovery, type DiscoverSort, NIGHT_ENDS_HOUR } from '@kataar/shared';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { moment, openingAhead, stillSelling } from '@/common/db/event-times.js';
import { events, organization, ticketTypes, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { whereRunningStands } from '@/modules/discover/domain/running.js';
import { PlacesLeftService } from '@/modules/discover/services/places-left.service.js';
import type { DiscoverQueryDto } from '@/modules/discover/dto/discover-query.dto.js';

/** Correlated, so that an event is one row however many prices it has. */
const cheapest = sql<number>`(select min(${ticketTypes.priceMinor}) from ${ticketTypes} where ${ticketTypes.eventId} = ${events.id})`;
// One currency per event, so its smallest is simply its currency
const currency = sql<string>`(select min(${ticketTypes.currency}) from ${ticketTypes} where ${ticketTypes.eventId} = ${events.id})`;

const NIGHT_MS = NIGHT_ENDS_HOUR * 60 * 60 * 1000;

/** Enough to choose from. The search finds the others. */
const MOST_CITIES = 100;

const contains = (column: AnyPgColumn, text: string) => sql`strpos(lower(${column}), lower(${text})) > 0`;

@Injectable()
export class DiscoverService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly placesLeft: PlacesLeftService,
  ) {}

  // ponytail: reads every event that is still to come and matches, to count them and to compare text and prices. Fine for
  // tens of thousands; put a search index in front when there are more, or when a sale brings everyone here at once.
  // ponytail: prices are compared as numbers, which is right while every store sells in one currency.
  async find({ q, category, city, from, to, maxPriceMinor, sort, limit, cursor }: DiscoverQueryDto): Promise<Discovery> {
    const now = this.clock.now();
    const onSale = and(eq(events.status, 'on_sale'), stillSelling(now));
    const since = from === undefined ? undefined : new Date(from);
    const matches = and(
      onSale,
      q === undefined ? undefined : or(contains(events.name, q), contains(venues.name, q), contains(venues.city, q), contains(organization.name, q)),
      category && or(eq(events.category, category), inArray(events.type, alsoShownIn(category))),
      city === undefined ? undefined : sql`lower(${venues.city}) = lower(${city})`,
      // Last night's party is still on when the day begins, and yet no part of it
      since && or(gte(events.startsAt, since), gt(events.endsAt, new Date(since.getTime() + NIGHT_MS))),
      to === undefined ? undefined : lt(events.startsAt, new Date(to)),
      maxPriceMinor === undefined ? undefined : lte(cheapest, maxPriceMinor),
    );
    const { after, orderBy } = ordered(sort, cursor, whereRunningStands(since, now));

    const { found, total, cities } = await this.tenantDb.asPublic(async (tx) => {
      // One more than asked for, to know whether there is a next page
      const rows = await tx
        .select({
          id: events.id,
          orgId: events.orgId,
          name: events.name,
          startsAt: events.startsAt,
          endsAt: events.endsAt,
          status: sql<'on_sale'>`${events.status}`,
          category: events.category,
          type: events.type,
          salesOpenAt: openingAhead(now),
          venue: { name: venues.name, city: venues.city, timezone: venues.timezone },
          cheapest: { priceMinor: cheapest.mapWith(Number), currency },
          store: { name: organization.name, slug: organization.slug },
          // Every section of the venue is on sale, so the venue's capacity is the event's
          capacity: venues.capacity,
        })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .innerJoin(organization, eq(organization.id, events.orgId))
        .where(and(matches, after))
        .orderBy(...orderBy)
        .limit(limit + 1);
      const [counted] = await tx
        .select({ total: sql<number>`count(*)::int` })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .innerJoin(organization, eq(organization.id, events.orgId))
        .where(matches);
      // Two organizers may write the same city differently; one spelling is enough to find both
      const named = await tx
        .select({ city: sql<string>`min(${venues.city})` })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .where(and(onSale, isNotNull(venues.city)))
        .groupBy(sql`lower(${venues.city})`)
        .orderBy(sql`count(*) desc`, sql`lower(${venues.city})`)
        .limit(MOST_CITIES);
      return { found: rows, total: counted?.total ?? 0, cities: named.map((row) => row.city).toSorted((a, b) => a.localeCompare(b)) };
    });

    const page = found.slice(0, limit);
    const left = await this.placesLeft.of(page);
    return {
      events: page.map(({ orgId: _orgId, capacity: _capacity, ...event }) => ({ ...event, left: left.get(event.id)! })),
      total,
      cities,
      nextCursor: found.length > limit ? (page.at(-1)?.id ?? null) : null,
      now,
    };
  }
}

/** The order of a list, and where it continues after an event. */
// ponytail: what starts between two pages moves to the end of its day, and may come a second time. Keep the first page's
// moment in the cursor once that happens to somebody.
function ordered(sort: DiscoverSort, cursor: string | undefined, running: ReturnType<typeof whereRunningStands>): { after: SQL | undefined; orderBy: SQL[] } {
  const place = (startsAt: SQL) => sql`case when ${startsAt} < ${moment(running.since)} then ${moment(running.at)} else ${startsAt} end`;
  switch (sort) {
    case 'soonest':
      return {
        after: cursor === undefined ? undefined : sql`(${place(sql`${events.startsAt}`)}, ${events.id}) > (select ${place(sql`last.starts_at`)}, last.id from ${events} last where last.id = ${cursor})`,
        orderBy: [asc(place(sql`${events.startsAt}`)), asc(events.id)],
      };
    case 'price':
      return {
        after:
          cursor === undefined
            ? undefined
            : sql`(${cheapest}, ${events.startsAt}, ${events.id}) > (select (select min(price.price_minor) from ${ticketTypes} price where price.event_id = last.id), last.starts_at, last.id from ${events} last where last.id = ${cursor})`,
        orderBy: [asc(cheapest), asc(events.startsAt), asc(events.id)],
      };
  }
}
