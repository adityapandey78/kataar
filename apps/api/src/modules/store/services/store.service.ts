import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, type SQL } from 'drizzle-orm';
import { partition } from 'es-toolkit';
import {
  EVENT_STATUS,
  type EventDetails,
  outingLevelOf,
  PLACES_LEFT,
  type SeriesDates,
  type ShownGreeting,
  type StoreHome,
  toBuyerPrice,
  withCurrentPrice,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { DB } from '@/common/db/db.js';
import { peopleOf } from '@/common/db/event-people.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { events, organization } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Clock } from '@/common/types/clock.js';
import type { Db, Tx } from '@/common/types/db.js';
import { pickOnePerSeries, summarizeOtherDates } from '@/modules/discover/domain/series.js';
import { PlacesLeftService } from '@/modules/discover/services/places-left.service.js';
import { ResponseCache } from '@/modules/discover/services/response-cache.service.js';
import { findComingEvents } from '@/modules/store/repositories/coming-events.js';
import {
  findBatches,
  findGates,
  findPublishedEvent,
  findSections,
  findShownGreetings,
  isPublished,
} from '@/modules/store/repositories/event-page.js';
import type { ComingEvent, Store } from '@/modules/store/types/services.js';

const MAX_CARDS = 100;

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
    const found = await this.db
      .select({ orgId: organization.id, name: organization.name, slug: organization.slug })
      .from(organization)
      .where(eq(organization.slug, slug));
    return firstOrNotFound(found, 'Store');
  }

  /** The organization behind a published event of this store. Drafts and other stores' events are not found. */
  async findOrgOfEvent(slug: string, eventId: string): Promise<string> {
    const { orgId } = await this.find(slug);
    firstOrNotFound(
      await this.tenantDb.withTenant(orgId, (tx) =>
        tx
          .select({ id: events.id })
          .from(events)
          .where(and(eq(events.id, eventId), isPublished)),
      ),
      'Event',
    );
    return orgId;
  }

  // ponytail: no paging. Of 600 dates that are to come at most 100 cards are shown; add a cursor when an organizer has more on at once.
  async loadUpcomingEvents(orgId: string): Promise<Pick<StoreHome, 'events' | 'now'>> {
    const now = this.clock.now();
    const isShown = and(eq(events.isPass, false), isNull(events.cancelledAt));
    const dates = await this.loadComingEvents(orgId, isShown, now);
    const cards = pickOnePerSeries(dates).slice(0, MAX_CARDS);
    return { events: cards.map((date) => toStoreCard(date, dates)), now };
  }

  /** What is still to come of a series. Those that are sold out or cancelled are there too, or somebody would look for them. Everybody who opens one of its dates asks this, so it is kept for a moment. */
  async loadSeries(orgId: string, seriesId: string): Promise<SeriesDates> {
    const dates = await this.responseCache.getOrLoad({ orgId, seriesId }, () =>
      this.loadSeriesDates(orgId, seriesId),
    );
    return { ...dates, now: this.clock.now() };
  }

  private async loadSeriesDates(
    orgId: string,
    seriesId: string,
  ): Promise<Omit<SeriesDates, 'now'>> {
    const now = this.clock.now();
    firstOrNotFound(
      await this.tenantDb.withTenant(orgId, (tx) =>
        tx
          .select({ id: events.id })
          .from(events)
          .where(and(eq(events.seriesId, seriesId), isPublished))
          .limit(1),
      ),
      'Series',
    );
    const coming = await this.loadComingEvents(orgId, eq(events.seriesId, seriesId), now);
    const [passes, dates] = partition(coming, ({ isPass }) => isPass);
    return {
      id: seriesId,
      dates: dates.map(toSeriesDate),
      // A date that is off is looked for, and says so. Nobody needs the price of a pass that is off
      passes: passes
        .filter(({ cancelled }) => !cancelled)
        .map((pass) => ({ ...toSeriesDate(pass), name: pass.name, cheapest: pass.cheapest })),
    };
  }

  /** By when they start, each with whether there are places. */
  private async loadComingEvents(
    orgId: string,
    where: SQL | undefined,
    now: Date,
  ): Promise<ComingEvent[]> {
    const rows = await this.tenantDb.withTenant(orgId, (tx) => findComingEvents(tx, where, now));
    const placesLeft = await this.placesLeft.countPlacesLeft(
      rows.map(({ id, capacity }) => ({ id, orgId, capacity })),
    );
    return rows.map(({ capacity: _capacity, ...event }) => {
      const left = placesLeft.get(event.id)!;
      const { priceMinor } = toBuyerPrice(event.cheapest.priceMinor);
      return {
        ...event,
        level: outingLevelOf(event),
        cheapest: { ...event.cheapest, priceMinor },
        poster: this.storage.toPicture(event.poster),
        left,
        hasPlaces: left !== PLACES_LEFT.NONE && event.status === EVENT_STATUS.ON_SALE,
      };
    });
  }

  loadEvent(orgId: string, eventId: string): Promise<EventDetails> {
    const now = this.clock.now();
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const { venueId, ...event } = firstOrNotFound(
        await findPublishedEvent(tx, eventId, now),
        'Event',
      );
      const gates = await findGates(tx, venueId);
      const sections = await findSections(tx, eventId);
      const { performers, sponsors } = (await peopleOf(tx, this.storage, [eventId]))(eventId);
      const allBatches = await findBatches(tx, eventId);
      // Whoever opens the page of an event that is off is not asked to plan for its next batch
      const batches = event.cancelled
        ? []
        : allBatches.map((batch) => ({ ...batch, ...toBuyerPrice(batch.priceMinor) }));
      return {
        ...event,
        performers,
        // Nobody is led on from an event that may not be real
        sponsors: event.stopped
          ? sponsors.map((sponsor) => ({ ...sponsor, link: null }))
          : sponsors,
        poster: this.storage.toPicture(event.poster),
        video: this.storage.toShownVideo(event.video),
        greetings: await this.loadGreetings(tx, event),
        venue: { ...event.venue, gates },
        hasMap: sections.some(({ placement }) => placement !== null),
        sections: withBuyerPrices(sections, batches, now),
        batches,
        now,
      };
    });
  }

  private async loadGreetings(
    tx: Tx,
    event: { id: string; seriesId: string | null },
  ): Promise<ShownGreeting[]> {
    const greetings = await findShownGreetings(tx, event);
    return greetings.flatMap(({ id, performer, words, file }) => {
      const video = this.storage.toShownVideo({ ...file, words });
      return video ? [{ id, performer, video }] : [];
    });
  }
}

/** `dates`: all that are to come in the store, for what the card says about the others of its series. */
const toStoreCard = (date: ComingEvent, dates: ComingEvent[]): StoreHome['events'][number] => {
  const {
    seriesId,
    day: _day,
    isPass: _isPass,
    cancelled: _cancelled,
    hasPlaces: _hasPlaces,
    ...card
  } = date;
  if (seriesId === null) {
    return { ...card, series: null };
  }
  const ofSeries = dates.filter((other) => other.seriesId === seriesId);
  return { ...card, series: { id: seriesId, ...summarizeOtherDates(date, ofSeries) } };
};

const toSeriesDate = ({
  id,
  startsAt,
  endsAt,
  status,
  cancelled,
  salesOpenAt,
  left,
}: ComingEvent): SeriesDates['dates'][number] => ({
  id,
  startsAt,
  endsAt,
  status,
  cancelled,
  salesOpenAt,
  left,
});

/** Each section with what its tickets cost right now. */
const withBuyerPrices = (
  sections: Awaited<ReturnType<typeof findSections>>,
  batches: EventDetails['batches'],
  now: Date,
): EventDetails['sections'] => {
  const batchesOfType = Map.groupBy(batches, ({ ticketTypeId }) => ticketTypeId);
  return sections.map(({ placement: _placement, ...section }) =>
    withCurrentPrice(
      { ...section, ...toBuyerPrice(section.priceMinor) },
      batchesOfType.get(section.ticketTypeId) ?? [],
      now,
    ),
  );
};
