import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { uniqBy } from 'es-toolkit';
import { LRUCache } from 'lru-cache';
import { MINUTE_MS, PLACES_LEFT } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { capacityOf, events, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Clock } from '@/common/types/clock.js';
import { describeAvailability } from '@/modules/discover/domain/card-availability.js';
import { isOnExplore } from '@/modules/discover/helpers/on-explore.js';
import { PlacesLeftService } from '@/modules/discover/services/places-left.service.js';
import type { CardAvailability } from '@/modules/discover/types/helpers.js';
import type { ShownEvent } from '@/modules/discover/types/services.js';

/** So long a date is passed over that was sold out. Somebody may give a ticket back. */
const REMEMBER_MS = 2 * MINUTE_MS;
/** Whoever has more on at once finds a card "sold out" now and then, although a later date has places. */
const MAX_REMEMBERED = 10_000;
/** The first question, and once more when it answered with a date that is sold out. The third is for one that sold out in between. */
const MAX_ROUNDS = 3;

/** Which date stands for its series on a card: the first with places. How many are left is no public fact, so no query can ask for it. */
@Injectable()
export class ChosenDatesService {
  /** Dates of series without a place. In each process: it costs one more question after a restart. */
  private readonly soldOutDates: LRUCache<string, true>;

  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly placesLeft: PlacesLeftService,
  ) {
    this.soldOutDates = new LRUCache({
      max: MAX_REMEMBERED,
      ttl: REMEMBER_MS,
      ttlResolution: 0,
      perf: { now: () => clock.now().getTime() },
    });
  }

  /** `load` gets the dates to pass over, and is asked again when it answered with one that has turned out to be sold out. */
  async chooseDates<Answer>(
    load: (soldOut: string[]) => Promise<Answer>,
    eventsShownIn: (answer: Answer) => ShownEvent[],
  ): Promise<{ answer: Answer; availability: Map<string, CardAvailability> }> {
    for (let round = 1; ; round++) {
      const passedOver = this.rememberedSoldOut();
      const answer = await load(passedOver);
      const shown = eventsShownIn(answer);
      const dates = await this.findDatesOfSeries(shown);
      const placesLeft = await this.placesLeft.countPlacesLeft(
        uniqBy([...shown, ...dates], ({ id }) => id),
      );
      const isSoldOut = ({ id }: { id: string }) => placesLeft.get(id) === PLACES_LEFT.NONE;
      this.remember(dates.filter(isSoldOut));

      const showsNewlySoldOut = shown.some(
        (event) => event.seriesId !== null && isSoldOut(event) && !passedOver.includes(event.id),
      );
      if (!showsNewlySoldOut || round === MAX_ROUNDS) {
        return { answer, availability: describeAvailability(shown, dates, placesLeft) };
      }
    }
  }

  /** All coming dates of these events' series. */
  private async findDatesOfSeries(shown: ShownEvent[]) {
    const seriesIds = [...new Set(shown.flatMap(({ seriesId }) => seriesId ?? []))];
    if (seriesIds.length === 0) {
      return [];
    }
    return this.tenantDb.asPublic((tx) =>
      tx
        .select({
          id: events.id,
          orgId: events.orgId,
          seriesId: events.seriesId,
          startsAt: events.startsAt,
          day: sql<string>`to_char(${events.startsAt} at time zone ${venues.timezone}, 'YYYY-MM-DD')`,
          capacity: capacityOf,
        })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .where(and(isOnExplore(this.clock.now()), inArray(events.seriesId, seriesIds)))
        .orderBy(events.startsAt, events.id),
    );
  }

  private rememberedSoldOut(): string[] {
    this.soldOutDates.purgeStale();
    return [...this.soldOutDates.keys()];
  }

  /** A full memory takes no new ones: none is forgotten before its time. */
  private remember(dates: { id: string }[]): void {
    for (const { id } of dates) {
      if (this.soldOutDates.size < MAX_REMEMBERED) {
        this.soldOutDates.set(id, true);
      }
    }
  }
}
