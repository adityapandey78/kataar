import { Inject, Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import {
  cityNamed,
  type ExplorePlace,
  indiaDay,
  LISTING_PART,
  type ListingPart,
  PLACES_LEFT,
  SHELF_NAME,
  TELLING_DESCRIPTION,
  weekendOf,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { capacityOf, events, organization, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import { NEW_MS } from '@/modules/discover/constants/shelves.js';
import { explainShelfPlace } from '@/modules/discover/domain/shelf-place.js';
import {
  countOfSeries,
  firstOnSaleAt,
  isInCity,
  isOnExplore,
} from '@/modules/discover/helpers/on-explore.js';
import { PlacesLeftService } from '@/modules/discover/services/places-left.service.js';
import { ShelvesService } from '@/modules/discover/services/shelves.service.js';

@Injectable()
export class ExplorePlaceService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly shelves: ShelvesService,
    private readonly placesLeft: PlacesLeftService,
  ) {}

  /** Null: Explore does not show it. */
  async explainPlace(eventId: string): Promise<ExplorePlace | null> {
    const now = this.clock.now();
    const found = await this.tenantDb.asPublic(async (tx) => {
      const event = await findEvent(tx, eventId, now);
      if (!event) {
        return null;
      }
      const city = event.writtenCity && (cityNamed(event.writtenCity)?.name ?? event.writtenCity);
      return { event, city, eventsInCity: await countEventsIn(tx, city, now) };
    });
    if (!found) {
      return null;
    }

    const { event, city, eventsInCity } = found;
    const shelves = await this.shelves.loadShelves(city ?? undefined);
    const placesLeft = await this.placesLeft.countPlacesLeft([event]);
    const isToCome = event.startsAt > now;
    const isOnSaleLately =
      event.publishedAt !== null && event.publishedAt.getTime() > now.getTime() - NEW_MS;
    return {
      city,
      top: explainShelfPlace({
        event,
        isOfWeekend: isToCome && weekendOf(indiaDay(now)).includes(indiaDay(event.startsAt)),
        isNew: isToCome && isOnSaleLately,
        hasPlaces: placesLeft.get(event.id) !== PLACES_LEFT.NONE,
        missing: findMissingParts(event),
        eventsInCity,
        shelves: {
          [SHELF_NAME.WEEKEND]: shelves.weekend?.days.flatMap((day) => day.events) ?? [],
          [SHELF_NAME.PICKED]: shelves.picked,
          [SHELF_NAME.AFFORDABLE]: shelves.affordable,
          [SHELF_NAME.FOR_CHILDREN]: shelves.forChildren,
          [SHELF_NAME.NEXT_WEEKEND]: shelves.nextWeekend,
          [SHELF_NAME.FRESH]: shelves.fresh,
          [SHELF_NAME.FESTIVALS]: shelves.festivals,
          [SHELF_NAME.OUTDOORS]: shelves.outdoors,
          [SHELF_NAME.IN_LANGUAGE]: shelves.inLanguage?.events ?? [],
        },
      }),
    };
  }
}

const findEvent = async (tx: Tx, eventId: string, now: Date) => {
  const [event] = await tx
    .select({
      id: events.id,
      seriesId: events.seriesId,
      orgId: events.orgId,
      name: events.name,
      startsAt: events.startsAt,
      publishedAt: firstOnSaleAt,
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
  return event;
};

const countEventsIn = async (tx: Tx, city: string | null, now: Date): Promise<number> => {
  const [counted] = await tx
    .select({ events: countOfSeries })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(and(isOnExplore(now), city ? isInCity(city) : undefined));
  return counted?.events ?? 0;
};

type EventToList = Pick<
  NonNullable<Awaited<ReturnType<typeof findEvent>>>,
  'posterId' | 'aboutLength' | 'address'
>;

const findMissingParts = ({ posterId, aboutLength, address }: EventToList): ListingPart[] => {
  const isThere: Record<ListingPart, boolean> = {
    [LISTING_PART.POSTER]: posterId !== null,
    [LISTING_PART.ABOUT]: aboutLength >= TELLING_DESCRIPTION,
    [LISTING_PART.ADDRESS]: address !== null,
  };
  return (Object.keys(isThere) as ListingPart[]).filter((part) => !isThere[part]);
};
