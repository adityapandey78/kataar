import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import {
  cityNamed,
  type ExplorePlace,
  indiaDay,
  LISTING_PART,
  type ListingPart,
  PLACES_LEFT,
  TELLING_DESCRIPTION,
  weekendOf,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { capacityOf, events, organization, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Clock } from '@/common/types/clock.js';
import { placeOnShelves } from '@/modules/discover/domain/standing.js';
import { spellingsOf } from '@/modules/discover/domain/suggested.js';
import {
  cityKey,
  countOfSeries,
  firstOnSale,
  isOnExplore,
} from '@/modules/discover/helpers/on-explore.js';
import { PlacesLeftService } from '@/modules/discover/services/places-left.service.js';
import { NEW_MS, ShelvesService } from '@/modules/discover/services/shelves.service.js';

/** Tells an organizer where people find one of their events. */
@Injectable()
export class StandingService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly shelves: ShelvesService,
    private readonly placesLeft: PlacesLeftService,
  ) {}

  /** Null: Explore does not show it. */
  async of(eventId: string): Promise<ExplorePlace | null> {
    const now = this.clock.now();
    const found = await this.tenantDb.asPublic(async (tx) => {
      const [event] = await tx
        .select({
          id: events.id,
          seriesId: events.seriesId,
          orgId: events.orgId,
          name: events.name,
          startsAt: events.startsAt,
          publishedAt: firstOnSale,
          posterId: events.posterId,
          // As the shelves count them
          aboutLength: sql<number>`length(coalesce(${events.description}, ''))`,
          address: venues.address,
          writtenCity: venues.city,
          capacity: capacityOf,
          store: { slug: organization.slug },
        })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .innerJoin(organization, eq(organization.id, events.orgId))
        .where(and(isOnExplore(now), eq(events.id, eventId)));
      if (!event) {
        return null;
      }
      const city = event.writtenCity && (cityNamed(event.writtenCity)?.name ?? event.writtenCity);
      const [there] = await tx
        .select({ events: countOfSeries })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .where(and(isOnExplore(now), city ? inArray(cityKey, spellingsOf(city)) : undefined));
      return { event, city, eventsThere: there?.events ?? 0 };
    });
    if (!found) {
      return null;
    }

    const { event, city, eventsThere } = found;
    const { weekend, picked, fresh } = await this.shelves.for(city ?? undefined);
    const left = await this.placesLeft.countPlacesLeft([event]);
    const isAhead = event.startsAt > now;
    return {
      city,
      top: placeOnShelves({
        event,
        isOfWeekend: isAhead && weekendOf(indiaDay(now)).includes(indiaDay(event.startsAt)),
        isNew:
          isAhead &&
          event.publishedAt !== null &&
          event.publishedAt.getTime() > now.getTime() - NEW_MS,
        hasPlaces: left.get(event.id) !== PLACES_LEFT.NONE,
        missing: missingIn(event),
        eventsThere,
        shelves: { weekend: weekend?.days.flatMap((day) => day.events) ?? [], picked, fresh },
      }),
    };
  }
}

const missingIn = ({
  posterId,
  aboutLength,
  address,
}: {
  posterId: string | null;
  aboutLength: number;
  address: string | null;
}): ListingPart[] => {
  const isThere: Record<ListingPart, boolean> = {
    [LISTING_PART.POSTER]: posterId !== null,
    [LISTING_PART.ABOUT]: aboutLength >= TELLING_DESCRIPTION,
    [LISTING_PART.ADDRESS]: address !== null,
  };
  return (Object.keys(isThere) as ListingPart[]).filter((part) => !isThere[part]);
};
