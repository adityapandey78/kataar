import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNotNull } from 'drizzle-orm';
import {
  DISCOVER_ERROR,
  DISCOVER_SORT,
  type DiscoveredEvent,
  type Discovery,
  EVENT_CATEGORY,
  type EventCategory,
  PLACES_LEFT,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { capacityOf, events, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { BadRequestError } from '@/common/errors/domain-error.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Clock } from '@/common/types/clock.js';
import { readCursor, writeCursor } from '@/modules/discover/domain/cursor.js';
import { summarizeDays } from '@/modules/discover/domain/days.js';
import { isSearch, toSearchRecord } from '@/modules/discover/domain/search-record.js';
import type { DiscoverQueryDto } from '@/modules/discover/dto/discover-query.dto.js';
import { toCard } from '@/modules/discover/helpers/cards.js';
import { isOnExplore } from '@/modules/discover/helpers/on-explore.js';
import { toSearchConditions } from '@/modules/discover/helpers/search-conditions.js';
import { findListedEvents } from '@/modules/discover/repositories/listed-events.js';
import { ChosenDatesService } from '@/modules/discover/services/chosen-dates.service.js';
import { FilterCountsService } from '@/modules/discover/services/filter-counts.service.js';
import { PlacesLeftService } from '@/modules/discover/services/places-left.service.js';
import { ResponseCache } from '@/modules/discover/services/response-cache.service.js';
import { SearchTally } from '@/modules/discover/services/search-tally.js';
import type { CursorPosition } from '@/modules/discover/types/domain.js';
import type { CardAvailability, CardRow } from '@/modules/discover/types/helpers.js';

/** The list of Explore, by what somebody asks for. */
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
    private readonly filterCounts: FilterCountsService,
  ) {}

  async find(query: DiscoverQueryDto): Promise<Discovery> {
    const lastEvent = this.readLastEvent(query);
    const answer = await this.responseCache.getOrLoad(query, () => this.search(query, lastEvent));
    if (answer.counts && isSearch(query)) {
      this.tally.record(toSearchRecord(query), answer.counts.total);
    }
    return answer;
  }

  /** Null for the first page. */
  private readLastEvent({ cursor, sort }: DiscoverQueryDto): CursorPosition | null {
    if (cursor === undefined) {
      return null;
    }
    const lastEvent = readCursor(cursor, sort, this.clock.now());
    if (lastEvent === null) {
      throw new BadRequestError(
        DISCOVER_ERROR.INVALID_CURSOR,
        'This cursor belongs to another question. Start again without it',
      );
    }
    return lastEvent;
  }

  // ponytail: reads every event that is still to come and matches, to count them and to compare text and prices. Up to about
  // 10,000; after that a table of its own (docs/decisions/phase-5.5.md, D6).
  // ponytail: prices are compared as numbers, which is right while every store sells in one currency.
  private async search(
    query: DiscoverQueryDto,
    lastEvent: CursorPosition | null,
  ): Promise<Discovery> {
    const now = this.clock.now();
    const soldOutPicks = query.picked ? await this.findSoldOutPicks(now) : [];
    const conditions = toSearchConditions(query, soldOutPicks, now);

    const pageOf = <Row>(rows: Row[]) => rows.slice(0, query.limit);
    const { answer: rows, availability } = await this.chosenDates.chooseDates(
      (soldOut) =>
        this.tenantDb.asPublic((tx) =>
          findListedEvents(tx, { query, conditions, lastEvent, now, soldOut }),
        ),
      pageOf,
    );
    const counts = lastEvent ? null : await this.filterCounts.count(query, conditions, now);

    const page = pageOf(rows);
    const lastOfPage = rows.length > query.limit ? page.at(-1) : undefined;
    return {
      events: page.map((event) =>
        this.toListedEvent(event, availability.get(event.id)!, query.category),
      ),
      counts,
      days: query.sort === DISCOVER_SORT.SOONEST ? summarizeDays(page) : null,
      nextCursor: lastOfPage
        ? writeCursor(query.sort, {
            now: lastEvent?.now ?? now,
            value: Number(lastOfPage.sortedBy),
            startsAt: lastOfPage.startsAt,
            id: lastOfPage.id,
          })
        : null,
      now,
    };
  }

  /** Only a list of festivals draws every day of a series. */
  private toListedEvent(
    event: CardRow & { seriesId: string | null },
    availability: CardAvailability,
    category: EventCategory | undefined,
  ): DiscoveredEvent {
    const card = toCard(event, availability, this.storage);
    return category === EVENT_CATEGORY.FESTIVAL && event.seriesId
      ? { ...card, dates: availability.days }
      : card;
  }

  /**
   * What was picked and has sold out is no advice any more, so it is neither listed nor counted.
   * ponytail: counts the places of every pick in India, which one person made by hand. With hundreds of them, only of the city that was asked for.
   */
  private async findSoldOutPicks(now: Date): Promise<string[]> {
    const picks = await this.tenantDb.asPublic((tx) =>
      tx
        .select({ id: events.id, orgId: events.orgId, capacity: capacityOf })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .where(and(isOnExplore(now), isNotNull(events.pickedAt))),
    );
    const placesLeft = await this.placesLeft.countPlacesLeft(picks);
    return picks.map(({ id }) => id).filter((id) => placesLeft.get(id) === PLACES_LEFT.NONE);
  }
}
