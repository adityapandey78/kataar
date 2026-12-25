import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, isNotNull, isNull, ne, not, type SQL, sql } from 'drizzle-orm';
import {
  toBuyerPrice,
  withCurrentPrice,
  EVENT_STATUS,
  type EventDetails,
  MEDIA_FILE_STATUS,
  outingLevelOf,
  PLACES_LEFT,
  type SeriesDates,
  type ShownGreeting,
  type StoreHome,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { coordinatesOf } from '@/common/db/coordinates.js';
import { DB } from '@/common/db/db.js';
import { peopleOf } from '@/common/db/event-people.js';
import { isCancelled, isOver, openingAhead, publicStatus } from '@/common/db/event-times.js';
import { greetingsOf, isGreetingOfPerson } from '@/common/db/greeting-of-person.js';
import { cheapestNow, nextTicketsAt } from '@/common/db/on-sale-now.js';
import {
  capacityOf,
  eventGreetings,
  eventPeople,
  events,
  eventSections,
  isItsVideo,
  mediaFiles,
  organization,
  organizerProfiles,
  placesOf,
  posterOf,
  profileFields,
  ticketBatches,
  ticketTypes,
  venueGates,
  venues,
  venueSections,
  videoFile,
  videoOf,
  visitOf,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Clock } from '@/common/types/clock.js';
import type { Db, Tx } from '@/common/types/db.js';
import { onePerSeries, summarizeOtherDates } from '@/modules/discover/domain/series.js';
import { PlacesLeftService } from '@/modules/discover/services/places-left.service.js';
import { ResponseCache } from '@/modules/discover/services/response-cache.service.js';
import type { Store } from '@/modules/store/types/services.js';

/** How many upcoming events a store page lists. */
const LISTED_EVENTS = 100;
/** Before the dates of a series are made one. */
const READ_EVENTS = 600;
/** Every query here filters by this, so `publicStatus` holds. */
const isPublished = ne(events.status, EVENT_STATUS.DRAFT);

/** What an organizer's store shows anyone: published events only, never drafts. */
@Injectable()
export class StoreService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly placesLeft: PlacesLeftService,
    private readonly responseCache: ResponseCache,
    private readonly storage: MediaStorage,
  ) {}

  async find(slug: string): Promise<Store> {
    const [store] = await this.db
      .select({ orgId: organization.id, name: organization.name, slug: organization.slug })
      .from(organization)
      .where(eq(organization.slug, slug));
    if (!store) {
      throw new NotFoundException('Store not found');
    }
    return store;
  }

  /** The organization behind a published event of this store. Drafts and other stores' events are not found. */
  async orgOfEvent(slug: string, eventId: string): Promise<string> {
    const { orgId } = await this.find(slug);
    const [event] = await this.tenantDb.withTenant(orgId, (tx) =>
      tx
        .select({ id: events.id })
        .from(events)
        .where(and(eq(events.id, eventId), isPublished)),
    );
    if (!event) {
      throw new NotFoundException('Event not found');
    }
    return orgId;
  }

  // ponytail: no paging. Of 600 dates that are to come at most 100 cards are shown; add a cursor when an organizer has more on at once.
  async upcomingEvents(orgId: string): Promise<Pick<StoreHome, 'events' | 'now'>> {
    const now = this.clock.now();
    const coming = await this.coming(
      orgId,
      now,
      and(eq(events.isPass, false), isNull(events.cancelledAt)),
    );
    const cards = onePerSeries(coming).slice(0, LISTED_EVENTS);
    return {
      events: cards.map(
        ({
          seriesId,
          isPass: _isPass,
          cancelled: _cancelled,
          day,
          hasPlaces: _hasPlaces,
          ...event
        }) => {
          const series =
            seriesId === null
              ? null
              : {
                  id: seriesId,
                  ...summarizeOtherDates(
                    { id: event.id, day },
                    coming.filter((date) => date.seriesId === seriesId),
                  ),
                };
          return { ...event, series };
        },
      ),
      now,
    };
  }

  /** What is still to come of a series. Those that are sold out or cancelled are there too, or somebody would look for them. Everybody who opens one of its dates asks this, so it is kept for a moment. */
  async series(orgId: string, seriesId: string): Promise<SeriesDates> {
    const dates = await this.responseCache.getOrLoad({ orgId, seriesId }, () =>
      this.datesOf(orgId, seriesId),
    );
    return { ...dates, now: this.clock.now() };
  }

  private async datesOf(orgId: string, seriesId: string): Promise<Omit<SeriesDates, 'now'>> {
    const now = this.clock.now();
    const [known] = await this.tenantDb.withTenant(orgId, (tx) =>
      tx
        .select({ id: events.id })
        .from(events)
        .where(and(eq(events.seriesId, seriesId), isPublished))
        .limit(1),
    );
    if (!known) {
      throw new NotFoundException('Series not found');
    }
    const all = (await this.coming(orgId, now, eq(events.seriesId, seriesId))).map(
      ({ id, name, startsAt, endsAt, status, cancelled, salesOpenAt, left, cheapest, isPass }) => ({
        date: { id, startsAt, endsAt, status, cancelled, salesOpenAt, left },
        name,
        cheapest,
        isPass,
      }),
    );
    return {
      id: seriesId,
      dates: all.filter(({ isPass }) => !isPass).map(({ date }) => date),
      // A date that is off is looked for, and says so. Nobody needs the price of a pass that is off
      passes: all
        .filter(({ isPass, date }) => isPass && !date.cancelled)
        .map(({ date, name, cheapest }) => ({ ...date, name, cheapest })),
    };
  }

  /** By when they start, each with whether there are places. */
  private async coming(orgId: string, now: Date, which: SQL | undefined) {
    const found = await this.tenantDb.withTenant(orgId, (tx) =>
      tx
        .select({
          id: events.id,
          seriesId: events.seriesId,
          isPass: events.isPass,
          name: events.name,
          poster: posterOf(events),
          startsAt: events.startsAt,
          endsAt: events.endsAt,
          day: sql<string>`to_char(${events.startsAt} at time zone ${venues.timezone}, 'YYYY-MM-DD')`,
          status: publicStatus(now),
          cancelled: isCancelled,
          category: events.category,
          type: events.type,
          level: events.level,
          minAge: events.minAge,
          salesOpenAt: openingAhead(now),
          nextTicketsAt: nextTicketsAt(now),
          venue: { name: venues.name, city: venues.city, timezone: venues.timezone },
          // One currency per event, so its smallest is simply its currency
          cheapest: {
            priceMinor: cheapestNow(now),
            currency: sql<string>`min(${ticketTypes.currency})`,
          },
          capacity: capacityOf,
        })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .innerJoin(ticketTypes, eq(ticketTypes.eventId, events.id))
        .where(and(isPublished, which, not(isOver(now))))
        .groupBy(events.id, venues.id)
        .orderBy(asc(events.startsAt), asc(events.id))
        .limit(READ_EVENTS),
    );
    const left = await this.placesLeft.countPlacesLeft(
      found.map(({ id, capacity }) => ({ id, orgId, capacity })),
    );
    return found.map(({ capacity: _capacity, ...event }) => {
      const word = left.get(event.id)!;
      const cheapest = {
        ...event.cheapest,
        priceMinor: toBuyerPrice(event.cheapest.priceMinor).priceMinor,
      };
      return {
        ...event,
        level: outingLevelOf(event),
        cheapest,
        poster: this.storage.picture(event.poster),
        left: word,
        hasPlaces: word !== PLACES_LEFT.NONE && event.status === EVENT_STATUS.ON_SALE,
      };
    });
  }

  event(orgId: string, eventId: string): Promise<EventDetails> {
    const now = this.clock.now();
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const [found] = await tx
        .select({
          id: events.id,
          seriesId: events.seriesId,
          isPass: events.isPass,
          venueId: events.venueId,
          name: events.name,
          poster: posterOf(events),
          video: videoOf(events),
          startsAt: events.startsAt,
          endsAt: events.endsAt,
          endIsGuess: events.endIsGuess,
          status: publicStatus(now),
          stopped: sql<boolean>`${events.stoppedBecause} is not null`,
          cancelled: isCancelled,
          doorsAt: events.doorsAt,
          description: events.description,
          minAge: events.minAge,
          languages: events.languages,
          terms: events.terms,
          ...visitOf(events),
          category: events.category,
          type: events.type,
          maxTicketsPerHold: events.maxTicketsPerHold,
          maxTicketsPerPerson: events.maxTicketsPerPerson,
          salesOpenAt: openingAhead(now),
          nextTicketsAt: nextTicketsAt(now),
          waitingRoom: events.waitingRoom,
          venue: {
            name: venues.name,
            city: venues.city,
            timezone: venues.timezone,
            address: venues.address,
            coordinates: coordinatesOf(venues),
          },
          seller: profileFields,
        })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .leftJoin(organizerProfiles, eq(organizerProfiles.orgId, events.orgId))
        .leftJoin(mediaFiles, isItsVideo)
        .where(and(eq(events.id, eventId), isPublished));
      if (!found) {
        throw new NotFoundException('Event not found');
      }
      const { venueId, ...event } = found;

      const gates = await tx
        .select({
          id: venueGates.id,
          name: venueGates.name,
          coordinates: coordinatesOf(venueGates),
          note: venueGates.note,
        })
        .from(venueGates)
        .where(eq(venueGates.venueId, venueId))
        .orderBy(asc(venueGates.id));
      const rows = await tx
        .select({
          id: venueSections.id,
          name: venueSections.name,
          kind: venueSections.kind,
          capacity: placesOf,
          gateId: venueSections.gateId,
          ticketTypeId: ticketTypes.id,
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
      const { performers, sponsors } = (await peopleOf(tx, this.storage, [eventId]))(eventId);
      const priced = await tx
        .select({
          id: ticketBatches.id,
          ticketTypeId: ticketBatches.ticketTypeId,
          name: ticketBatches.name,
          priceMinor: ticketBatches.priceMinor,
          opensAt: ticketBatches.opensAt,
          endsAt: ticketBatches.endsAt,
          quantity: ticketBatches.quantity,
          soldOut: sql<boolean>`${ticketBatches.fullAt} is not null`,
        })
        .from(ticketBatches)
        .where(eq(ticketBatches.eventId, eventId))
        .orderBy(asc(ticketBatches.ticketTypeId), asc(ticketBatches.position));
      // Whoever opens the page of an event that is off is not asked to plan for its next batch
      const batches = event.cancelled
        ? []
        : priced.map((batch) => ({ ...batch, ...toBuyerPrice(batch.priceMinor) }));
      const batchesOf = Map.groupBy(batches, ({ ticketTypeId }) => ticketTypeId);
      return {
        ...event,
        performers,
        // Nobody is led on from an event that may not be real
        sponsors: event.stopped ? sponsors.map((one) => ({ ...one, link: null })) : sponsors,
        poster: this.storage.picture(event.poster),
        video: this.storage.shownVideo(event.video),
        greetings: await this.greetings(tx, event),
        venue: { ...event.venue, gates },
        hasMap: rows.some(({ placement }) => placement !== null),
        sections: rows.map(({ placement: _placement, ...section }) =>
          withCurrentPrice(
            { ...section, ...toBuyerPrice(section.priceMinor) },
            batchesOf.get(section.ticketTypeId) ?? [],
            now,
          ),
        ),
        batches,
        now,
      };
    });
  }

  /** Only those its organizer has said yes to. */
  private async greetings(
    tx: Tx,
    event: { id: string; seriesId: string | null },
  ): Promise<ShownGreeting[]> {
    const found = await tx
      .select({
        id: eventGreetings.id,
        performer: eventPeople.name,
        words: eventGreetings.words,
        file: videoFile,
      })
      .from(eventGreetings)
      .innerJoin(eventPeople, isGreetingOfPerson)
      .innerJoin(
        mediaFiles,
        and(
          eq(mediaFiles.id, eventGreetings.fileId),
          eq(mediaFiles.status, MEDIA_FILE_STATUS.READY),
        ),
      )
      .where(and(greetingsOf(tx, event), isNotNull(eventGreetings.shownAt)))
      .orderBy(asc(eventGreetings.shownAt));
    return found.flatMap(({ id, performer, words, file }) => {
      const video = this.storage.shownVideo({ ...file, words });
      return video ? [{ id, performer, video }] : [];
    });
  }
}
