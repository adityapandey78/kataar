import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, min, ne, sql } from 'drizzle-orm';
import { asBuyerPays, type EventDetails, type StoreHome } from '@kataar/shared';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { coordinatesOf } from '@/common/db/coordinates.js';
import { DB, type Db } from '@/common/db/db.js';
import { eventEnd, moment, openingAhead, publicStatus } from '@/common/db/event-times.js';
import { events, eventSections, organization, organizerProfiles, posterOf, profileFields, ticketTypes, venueGates, venues, venueSections } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import { PlacesLeftService } from '@/modules/discover/services/places-left.service.js';

/** How many upcoming events a store page lists. */
const LISTED_EVENTS = 100;
/** Every query here filters by this, so `publicStatus` holds. */
const isPublished = ne(events.status, 'draft');

export interface Store {
  orgId: string;
  name: string;
  slug: string;
}

/** What an organizer's store shows anyone: published events only, never drafts. */
@Injectable()
export class StoreService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly placesLeft: PlacesLeftService,
    private readonly storage: MediaStorage,
  ) {}

  async find(slug: string): Promise<Store> {
    const [store] = await this.db
      .select({ orgId: organization.id, name: organization.name, slug: organization.slug })
      .from(organization)
      .where(eq(organization.slug, slug));
    if (!store) throw new NotFoundException('Store not found');
    return store;
  }

  /** The organization behind a published event of this store. Drafts and other stores' events are not found. */
  async orgOfEvent(slug: string, eventId: string): Promise<string> {
    const { orgId } = await this.find(slug);
    const [event] = await this.tenantDb.withTenant(orgId, (tx) =>
      tx.select({ id: events.id }).from(events).where(and(eq(events.id, eventId), isPublished)),
    );
    if (!event) throw new NotFoundException('Event not found');
    return orgId;
  }

  // ponytail: the next 100 events, no paging; add a cursor when an organizer lists more than that at once.
  async upcomingEvents(orgId: string): Promise<Pick<StoreHome, 'events' | 'now'>> {
    const now = this.clock.now();
    const upcoming = await this.tenantDb.withTenant(orgId, (tx) =>
      tx
        .select({
          id: events.id,
          name: events.name,
          poster: posterOf(events),
          startsAt: events.startsAt,
          endsAt: events.endsAt,
          status: publicStatus(now),
          category: events.category,
          type: events.type,
          salesOpenAt: openingAhead(now),
          venue: { name: venues.name, city: venues.city, timezone: venues.timezone },
          // One currency per event, so its smallest is simply its currency
          cheapest: { priceMinor: min(ticketTypes.priceMinor).mapWith(Number), currency: sql<string>`min(${ticketTypes.currency})` },
          // Every section of the venue is on sale, so the venue's capacity is the event's
          capacity: venues.capacity,
        })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .innerJoin(ticketTypes, eq(ticketTypes.eventId, events.id))
        .where(and(isPublished, sql`${eventEnd} > ${moment(now)}`))
        .groupBy(events.id, venues.id)
        .orderBy(asc(events.startsAt), asc(events.id))
        .limit(LISTED_EVENTS),
    );
    const left = await this.placesLeft.of(upcoming.map(({ id, capacity }) => ({ id, orgId, capacity })));
    return { events: upcoming.map(({ capacity: _capacity, ...event }) => ({ ...event, poster: this.storage.picture(event.poster), cheapest: { ...event.cheapest, priceMinor: asBuyerPays(event.cheapest.priceMinor).priceMinor }, left: left.get(event.id)! })), now };
  }

  event(orgId: string, eventId: string): Promise<EventDetails> {
    const now = this.clock.now();
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const [found] = await tx
        .select({
          id: events.id,
          venueId: events.venueId,
          name: events.name,
          poster: posterOf(events),
          startsAt: events.startsAt,
          endsAt: events.endsAt,
          status: publicStatus(now),
          doorsAt: events.doorsAt,
          description: events.description,
          minAge: events.minAge,
          languages: events.languages,
          terms: events.terms,
          category: events.category,
          type: events.type,
          maxTicketsPerHold: events.maxTicketsPerHold,
          maxTicketsPerPerson: events.maxTicketsPerPerson,
          salesOpenAt: openingAhead(now),
          waitingRoom: events.waitingRoom,
          venue: { name: venues.name, city: venues.city, timezone: venues.timezone, address: venues.address, coordinates: coordinatesOf(venues) },
          seller: profileFields,
        })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .leftJoin(organizerProfiles, eq(organizerProfiles.orgId, events.orgId))
        .where(and(eq(events.id, eventId), isPublished));
      if (!found) throw new NotFoundException('Event not found');
      const { venueId, ...event } = found;

      const gates = await tx
        .select({ id: venueGates.id, name: venueGates.name, coordinates: coordinatesOf(venueGates), note: venueGates.note })
        .from(venueGates)
        .where(eq(venueGates.venueId, venueId))
        .orderBy(asc(venueGates.id));
      const rows = await tx
        .select({
          id: venueSections.id,
          name: venueSections.name,
          kind: venueSections.kind,
          capacity: venueSections.capacity,
          gateId: venueSections.gateId,
          ticketType: ticketTypes.name,
          priceMinor: ticketTypes.priceMinor,
          currency: ticketTypes.currency,
          placement: venueSections.placement,
        })
        .from(eventSections)
        .innerJoin(venueSections, eq(venueSections.id, eventSections.sectionId))
        .innerJoin(ticketTypes, eq(ticketTypes.id, eventSections.ticketTypeId))
        .where(eq(eventSections.eventId, eventId))
        .orderBy(asc(venueSections.id));
      return {
        ...event,
        poster: this.storage.picture(event.poster),
        venue: { ...event.venue, gates },
        hasMap: rows.some(({ placement }) => placement !== null),
        sections: rows.map(({ placement: _placement, ...section }) => ({ ...section, ...asBuyerPays(section.priceMinor) })),
        now,
      };
    });
  }
}
