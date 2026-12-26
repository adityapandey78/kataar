import { Inject, Injectable } from '@nestjs/common';
import { and, gt, not } from 'drizzle-orm';
import { uniqBy } from 'es-toolkit';
import {
  cityNamed,
  EVENTS_FOR_CHOICE,
  EVENTS_FOR_TOOLS,
  indiaDay,
  type Language,
  PLACES_LEFT,
  type Shelves,
  startOfIndiaDay,
  weekendOf,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { events } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Clock } from '@/common/types/clock.js';
import { ELSEWHERE, SHELVES_OF_SMALL_CITY } from '@/modules/discover/constants/shelves.js';
import { fillShelves, startDay } from '@/modules/discover/domain/shelf.js';
import { toCard } from '@/modules/discover/helpers/cards.js';
import { isInCity, isOnBetween, isOnExplore } from '@/modules/discover/helpers/on-explore.js';
import { listShelves } from '@/modules/discover/helpers/shelf-lists.js';
import {
  type CandidateRow,
  countForShelves,
  findLocalLanguage,
  findShelfCandidates,
} from '@/modules/discover/repositories/shelf-candidates.js';
import { ChosenDatesService } from '@/modules/discover/services/chosen-dates.service.js';
import { ResponseCache } from '@/modules/discover/services/response-cache.service.js';
import type { ShelfList } from '@/modules/discover/types/repositories.js';
import type { ShelfCandidates } from '@/modules/discover/types/services.js';

@Injectable()
export class ShelvesService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly chosenDates: ChosenDatesService,
    private readonly responseCache: ResponseCache,
    private readonly storage: MediaStorage,
  ) {}

  loadShelves(city?: string): Promise<Shelves> {
    // By our name for it, so that nobody fills the memory with ways to write one
    const cityName = city === undefined ? undefined : (cityNamed(city)?.name ?? city.toLowerCase());
    return this.responseCache.getOrLoad({ shelves: cityName ?? null }, () =>
      this.composeShelves(cityName),
    );
  }

  private async composeShelves(city: string | undefined): Promise<Shelves> {
    const now = this.clock.now();
    const { answer: found, availability } = await this.chosenDates.chooseDates(
      (soldOut) => this.findCandidates(city, soldOut, now),
      ({ rows }) => uniqBy(rows, ({ id }) => id),
    );
    const toCards = (rows: CandidateRow[]) =>
      rows.map((row) => toCard(row, availability.get(row.id)!, this.storage));

    const shelves = fillShelves({
      total: found.total,
      isAllOfIndia: city === undefined,
      candidates: found.rows.map((row) => ({
        ...row,
        shelf: found.lists[row.list]!.shelf,
        hasPlaces: availability.get(row.id)!.left !== PLACES_LEFT.NONE,
      })),
    });
    const weekendByDay = [...Map.groupBy(shelves.weekend, startDay)];
    return {
      weekend:
        weekendByDay.length === 0
          ? null
          : {
              days: weekendByDay.map(([day, rows]) => ({ day, events: toCards(rows) })),
              events: found.weekendTotal,
            },
      picked: toCards(shelves.picked),
      affordable: toCards(shelves.affordable),
      forChildren: toCards(shelves.forChildren),
      nextWeekend: toCards(shelves.nextWeekend),
      fresh: toCards(shelves.fresh),
      festivals: toCards(shelves.festivals),
      outdoors: toCards(shelves.outdoors),
      inLanguage:
        found.language === null || shelves.inLanguage.length === 0
          ? null
          : { language: found.language, events: toCards(shelves.inLanguage) },
      elsewhere: toCards(shelves.elsewhere),
      now,
    };
  }

  /** A place with few events has no shelves of its own, only what is on elsewhere. */
  private findCandidates(
    city: string | undefined,
    soldOut: string[],
    now: Date,
  ): Promise<ShelfCandidates> {
    const inCity = city === undefined ? undefined : isInCity(city);
    const isHere = and(isOnExplore(now), inCity);
    const weekend = weekendOf(indiaDay(now));
    const isAtWeekend = isOnBetween(
      startOfIndiaDay(weekend[0]!),
      startOfIndiaDay(weekend.at(-1)!, 1),
    );
    return this.tenantDb.asPublic(async (tx) => {
      const counts = await countForShelves(tx, isHere, isAtWeekend);
      if (counts.total < EVENTS_FOR_TOOLS) {
        const lists = inCity
          ? [{ shelf: ELSEWHERE, fits: gt(events.startsAt, now) } satisfies ShelfList]
          : [];
        const rows = inCity
          ? await findShelfCandidates(tx, not(inCity), lists, { now, soldOut, limitCities: true })
          : [];
        return { ...counts, language: null, lists, rows };
      }

      const hasChoice = counts.total >= EVENTS_FOR_CHOICE;
      const language: Language | null =
        hasChoice && inCity ? await findLocalLanguage(tx, isHere) : null;
      const lists = listShelves(now, language).filter(
        ({ shelf }) => hasChoice || SHELVES_OF_SMALL_CITY.includes(shelf),
      );
      const limitCities = inCity === undefined;
      const rows = await findShelfCandidates(tx, inCity, lists, { now, soldOut, limitCities });
      return { ...counts, language, lists, rows };
    });
  }
}
