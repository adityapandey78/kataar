import { Inject, Injectable } from '@nestjs/common';
import { subMilliseconds } from 'date-fns';
import { and, gt, gte, isNotNull, lt, not, type SQL, sql } from 'drizzle-orm';
import { uniqBy } from 'es-toolkit';
import {
  cityNamed,
  DAY_MS,
  EVENTS_FOR_CHOICE,
  EVENTS_FOR_TOOLS,
  indiaDay,
  MOST_OF_CITY,
  PLACES_LEFT,
  type Shelves,
  startOfIndiaDay,
  weekendOf,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { toTimestamptz } from '@/common/db/event-times.js';
import { events } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Clock } from '@/common/types/clock.js';
import { selectForShelf } from '@/modules/discover/domain/shelf.js';
import { toCard } from '@/modules/discover/helpers/cards.js';
import {
  firstOnSaleAt,
  isInCity,
  isOnBetween,
  isOnExplore,
} from '@/modules/discover/helpers/on-explore.js';
import {
  type CandidateRow,
  countForShelves,
  findShelfCandidates,
} from '@/modules/discover/repositories/shelf-candidates.js';
import { ChosenDatesService } from '@/modules/discover/services/chosen-dates.service.js';
import { ResponseCache } from '@/modules/discover/services/response-cache.service.js';

/** So long an event is new. */
export const NEW_MS = 7 * DAY_MS;
const MAX_OF_DAY = 4;
const MAX_IN_ROW = 5;

/** The few events at the top of Explore. */
@Injectable()
export class ShelvesService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly chosenDates: ChosenDatesService,
    private readonly responseCache: ResponseCache,
    private readonly storage: MediaStorage,
  ) {}

  /** Without a city they are for all of India. */
  loadShelves(city?: string): Promise<Shelves> {
    // By our name for it, so that nobody fills the memory with ways to write one
    const cityName = city === undefined ? undefined : (cityNamed(city)?.name ?? city.toLowerCase());
    return this.responseCache.getOrLoad({ shelves: cityName ?? null }, () =>
      this.fillShelves(cityName),
    );
  }

  private async fillShelves(city: string | undefined): Promise<Shelves> {
    const now = this.clock.now();
    const weekendDays = weekendOf(indiaDay(now));
    const { answer: candidates, availability } = await this.chosenDates.chooseDates(
      (soldOut) => this.findCandidates(city, weekendDays, soldOut, now),
      ({ weekend, picked, fresh, elsewhere }) =>
        uniqBy([...weekend, ...picked, ...fresh, ...elsewhere], ({ id }) => id),
    );
    const toCandidates = (rows: CandidateRow[]) =>
      rows.map((row) => ({
        ...row,
        hasPlaces: availability.get(row.id)!.left !== PLACES_LEFT.NONE,
      }));
    const toCards = (rows: CandidateRow[]) =>
      rows.map((row) => toCard(row, availability.get(row.id)!, this.storage));

    const requireComplete = candidates.total >= EVENTS_FOR_CHOICE;
    const weekend = selectForShelf(toCandidates(candidates.weekend), {
      maxEvents: weekendDays.length * MAX_OF_DAY,
      requireComplete,
      parts: { partOf: startDay, maxEvents: MAX_OF_DAY },
    });
    // Also what stands under the weekend: that somebody chose it is news about it
    const picked = selectForShelf(toCandidates(candidates.picked), {
      maxEvents: MAX_IN_ROW,
      requireComplete: false,
    });
    const shownAbove = new Set([...weekend, ...picked].map(seriesOrEventId));
    const fresh = selectForShelf(
      toCandidates(candidates.fresh.filter((row) => !shownAbove.has(seriesOrEventId(row)))),
      { maxEvents: MAX_IN_ROW, requireComplete },
    );
    const elsewhere = selectForShelf(toCandidates(candidates.elsewhere), {
      maxEvents: MAX_IN_ROW,
      requireComplete: false,
      parts: { partOf: cityOf, maxEvents: MOST_OF_CITY },
    });

    const weekendByDay = [...Map.groupBy(weekend, startDay)];
    return {
      weekend:
        weekend.length === 0
          ? null
          : {
              days: weekendByDay.map(([day, rows]) => ({ day, events: toCards(rows) })),
              events: candidates.weekendTotal,
            },
      picked: toCards(picked),
      fresh: toCards(fresh),
      elsewhere: toCards(elsewhere),
      now,
    };
  }

  /** A place with few events has no shelves of its own, only what is on elsewhere. */
  private findCandidates(
    city: string | undefined,
    weekendDays: string[],
    soldOut: string[],
    now: Date,
  ) {
    const inCity = city === undefined ? undefined : isInCity(city);
    const isToCome = gt(events.startsAt, now);
    return this.tenantDb.asPublic(async (tx) => {
      const find = (where: SQL | undefined, limitCities = false) =>
        findShelfCandidates(tx, where, { now, soldOut, limitCities });

      const counts = await countForShelves(
        tx,
        and(isOnExplore(now), inCity),
        isOnBetween(startOfIndiaDay(weekendDays[0]!), startOfIndiaDay(weekendDays.at(-1)!, 1)),
      );
      if (counts.total < EVENTS_FOR_TOOLS) {
        const elsewhere = inCity ? await find(and(isToCome, not(inCity)), true) : [];
        return { ...counts, weekend: [], picked: [], fresh: [], elsewhere };
      }

      const weekend: CandidateRow[] = [];
      for (const day of weekendDays) {
        // What is on over the weekend, but began before, is no plan for Saturday
        const startsThatDay = and(
          gte(events.startsAt, startOfIndiaDay(day)),
          lt(events.startsAt, startOfIndiaDay(day, 1)),
        );
        weekend.push(...(await find(and(inCity, isToCome, startsThatDay))));
      }
      // Also what runs already: an exhibition is worth an evening until its last
      const picked = await find(and(inCity, isNotNull(events.pickedAt)));
      const isNew = sql`${firstOnSaleAt} > ${toTimestamptz(subMilliseconds(now, NEW_MS))}`;
      const fresh = await find(and(inCity, isToCome, isNew));
      return { ...counts, weekend, picked, fresh, elsewhere: [] };
    });
  }
}

const startDay = ({ startsAt }: Pick<CandidateRow, 'startsAt'>) => indiaDay(startsAt);

const cityOf = ({ venue }: Pick<CandidateRow, 'venue'>) =>
  cityNamed(venue.city ?? '')?.name ?? venue.city ?? '';

/** One of its dates stands for a series. */
const seriesOrEventId = ({ id, seriesId }: Pick<CandidateRow, 'id' | 'seriesId'>) => seriesId ?? id;
