import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, or, type SQL, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { cityNamed, type Suggestions } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { events, organization, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Clock } from '@/common/types/clock.js';
import { singular, significantWords } from '@/modules/discover/domain/search-terms.js';
import {
  citiesLike,
  fullest,
  kindsIn,
  MOST_OF_EACH,
  spellingsOf,
  wanted,
} from '@/modules/discover/domain/suggested.js';
import {
  cityKey,
  countOfSeries,
  hasWord,
  isOnExplore,
  nthOfSeries,
} from '@/modules/discover/helpers/on-explore.js';
import { OverviewService } from '@/modules/discover/services/overview.service.js';
import { ResponseCache } from '@/modules/discover/services/response-cache.service.js';

/** More than this nobody reads while typing, and a phone has no room for it. */
const MOST = 9;
/** One name on the bill of an event. */
const performer = sql`performer`;

/** What somebody may mean who is still typing: a kind of event, a city, an event, somebody on stage or an organizer. */
@Injectable()
export class SuggestionsService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly responseCache: ResponseCache,
    private readonly overview: OverviewService,
    private readonly storage: MediaStorage,
  ) {}

  async for(q: string, chosen: string | undefined): Promise<Suggestions> {
    const words = significantWords(q);
    const typedCity = words.find((word) => cityNamed(word));
    const rest = words.filter((word) => word !== typedCity);
    const city = typedCity ?? chosen;
    const groups = await this.overview.groups();
    const spellings = city === undefined ? [] : spellingsOf(city);
    const there =
      city === undefined
        ? groups
        : groups.filter((group) => group.city && spellings.includes(group.city.toLowerCase()));
    const kinds = kindsIn(there, words.length > 0 ? wanted(rest) : fullest(there));
    const cities = citiesLike(words, groups);
    const named =
      words.length > 0
        ? await this.responseCache.getOrLoad({ suggest: words, city }, () =>
            this.named(words, rest, typedCity, city),
          )
        : { events: [], performers: [], stores: [] };
    const events = named.events.map((event) => ({
      ...event,
      poster: this.storage.picture(event.poster),
    }));
    const performers = named.performers.slice(
      0,
      MOST - kinds.length - cities.length - events.length,
    );
    const stores = named.stores.slice(
      0,
      MOST - kinds.length - cities.length - events.length - performers.length,
    );
    return {
      city: city === undefined ? null : (cityNamed(city)?.name ?? null),
      kinds,
      cities,
      events,
      performers,
      stores,
    };
  }

  /** Events, performers and organizers by their names. "Raga pune" is a raga in Pune, or one with Pune in its name, and "Pune" alone is only the latter. */
  private named(
    words: string[],
    rest: string[],
    typedCity: string | undefined,
    city: string | undefined,
  ) {
    const now = this.clock.now();
    return this.tenantDb.asPublic(async (tx) => {
      // Not a join: the row security of venues would be asked for every event that has names
      const inTypedCity =
        typedCity !== undefined && rest.length > 0
          ? inArray(
              events.venueId,
              tx
                .select({ id: venues.id })
                .from(venues)
                .where(inArray(cityKey, spellingsOf(typedCity))),
            )
          : undefined;
      const isMeant = (name: AnyPgColumn | SQL) =>
        or(isCalled(name, words), inTypedCity && and(isCalled(name, rest), inTypedCity));
      const isThere =
        city === undefined
          ? sql<boolean>`true`
          : sql<boolean>`coalesce(${inArray(cityKey, spellingsOf(city))}, false)`;
      const one = tx
        .select({
          id: events.id,
          name: events.name,
          posterId: events.posterId,
          posterWidth: events.posterWidth,
          posterHeight: events.posterHeight,
          startsAt: events.startsAt,
          city: sql<string | null>`${venues.city}`.as('city'),
          timezone: venues.timezone,
          slug: organization.slug,
          isThere: isThere.as('is_there'),
          nth: nthOfSeries().as('nth'),
        })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .innerJoin(organization, eq(organization.id, events.orgId))
        .where(and(isOnExplore(now), isMeant(events.name)))
        .as('one');
      const found = await tx
        .select()
        .from(one)
        .where(eq(one.nth, 1))
        .orderBy(desc(one.isThere), asc(one.startsAt), asc(one.id))
        .limit(MOST_OF_EACH);
      return {
        events: found.map(
          ({
            id,
            name,
            posterId,
            posterWidth,
            posterHeight,
            startsAt,
            city: where,
            timezone,
            slug,
          }) => ({
            id,
            name,
            poster: { id: posterId, width: posterWidth, height: posterHeight },
            startsAt,
            venue: { city: where, timezone },
            store: { slug },
          }),
        ),
        stores: await tx
          .select({ name: organization.name, slug: organization.slug, events: countOfSeries })
          .from(events)
          .innerJoin(organization, eq(organization.id, events.orgId))
          .where(and(isOnExplore(now), isCalled(organization.name, words)))
          .groupBy(organization.id)
          .orderBy(desc(countOfSeries), asc(organization.name))
          .limit(MOST_OF_EACH),
        // The same person at two organizers is written in two ways, so capitals do not count
        performers: await tx
          .select({ name: sql<string>`min(${performer})`, events: countOfSeries })
          .from(events)
          .innerJoin(sql`unnest(${events.performerNames}) performer`, isMeant(performer))
          .where(isOnExplore(now))
          .groupBy(sql`lower(${performer})`)
          .orderBy(desc(countOfSeries), sql`lower(${performer})`)
          .limit(MOST_OF_EACH),
      };
    });
  }
}

/** As the search does it: "treks" finds "Fort Trek". */
const isCalled = (name: AnyPgColumn | SQL, words: string[]) =>
  and(...words.map((word) => hasWord(name, singular(word))));
