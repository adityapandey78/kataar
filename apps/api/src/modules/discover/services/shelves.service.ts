import { Inject, Injectable } from '@nestjs/common';
import { subMilliseconds } from 'date-fns';
import {
  and,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  lt,
  lte,
  not,
  type SQL,
  type SQLWrapper,
  sql,
} from 'drizzle-orm';
import {
  cityNamed,
  DAY_MS,
  type DiscoveredEvent,
  EVENTS_FOR_CHOICE,
  EVENTS_FOR_TOOLS,
  indiaDay,
  MOST_OF_CITY,
  MOST_OF_ORGANIZER,
  PLACES_LEFT,
  type Shelves,
  startOfIndiaDay,
  TELLING_DESCRIPTION,
  weekendOf,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { toTimestamptz } from '@/common/db/event-times.js';
import { events, organization, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import { selectForShelf } from '@/modules/discover/domain/shelf.js';
import { spellingsOf } from '@/modules/discover/domain/suggested.js';
import { asCard, cardColumns } from '@/modules/discover/helpers/cards.js';
import {
  cityKey,
  countOfSeries,
  firstOnSale,
  isOn,
  isOnExplore,
  nthOfSeries,
  seriesKey,
} from '@/modules/discover/helpers/on-explore.js';
import { ChosenDatesService } from '@/modules/discover/services/chosen-dates.service.js';
import { ResponseCache } from '@/modules/discover/services/response-cache.service.js';
import type { Candidate } from '@/modules/discover/types/domain.js';

/** So long an event is new. */
export const NEW_MS = 7 * DAY_MS;
const OF_EACH_DAY = 4;
const IN_A_ROW = 5;
/** ponytail: the soonest complete ones that are looked at for a shelf, because the places of each have to be counted. If most of them are sold out, a shelf stays shorter than it could be. */
const CANDIDATES = 20;
/** Of one organizer, or one city, before the limit: else somebody with many events would leave no candidates for the others. One to spare, for when another is sold out. */
const OF_ONE = Math.max(MOST_OF_ORGANIZER, MOST_OF_CITY) + 1;

/** Name, poster, what happens, and where: enough to know what one is going to. */
const isComplete = sql<boolean>`(${events.posterId} is not null and length(coalesce(${events.description}, '')) >= ${TELLING_DESCRIPTION} and ${venues.address} is not null)`;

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

  for(city?: string): Promise<Shelves> {
    // By our name for it, so that nobody fills the memory with ways to write one
    const place = city === undefined ? undefined : (cityNamed(city)?.name ?? city.toLowerCase());
    return this.responseCache.getOrLoad({ shelves: place ?? null }, () => this.choose(place));
  }

  private async choose(city: string | undefined): Promise<Shelves> {
    const now = this.clock.now();
    const days = weekendOf(indiaDay(now));
    const here = city === undefined ? undefined : inArray(cityKey, spellingsOf(city));

    const { answer, counted } = await this.chosenDates.chooseDates(
      (soldOut) => this.find(now, days, here, soldOut),
      ({ weekend, picked, fresh, elsewhere }) => [
        ...new Map(
          [...weekend, ...picked, ...fresh, ...elsewhere].map((row) => [row.id, row]),
        ).values(),
      ],
    );
    const { all, ofWeekend, weekend, picked, fresh, elsewhere } = answer;
    const choosy = all >= EVENTS_FOR_CHOICE;
    const asCandidate = (row: Row) =>
      ({ ...row, hasPlaces: counted.get(row.id)!.left !== PLACES_LEFT.NONE }) satisfies Candidate;
    const cards = (chosen: Row[]): DiscoveredEvent[] =>
      chosen.map((row) => asCard(row, counted.get(row.id)!, this.storage));

    const dayOf = ({ startsAt }: Row) => indiaDay(startsAt);
    const atWeekend = selectForShelf<Row & Candidate>(weekend.map(asCandidate), {
      most: days.length * OF_EACH_DAY,
      choosy,
      parts: { of: dayOf, most: OF_EACH_DAY },
    });
    // Also what stands under the weekend: that somebody chose it is news about it
    const byHand = selectForShelf(picked.map(asCandidate), { most: IN_A_ROW, choosy: false });
    const above = new Set([...atWeekend, ...byHand].map(keyOf));
    return {
      weekend:
        atWeekend.length === 0
          ? null
          : {
              days: [...Map.groupBy(atWeekend, dayOf)].map(([day, theirs]) => ({
                day,
                events: cards(theirs),
              })),
              events: ofWeekend,
            },
      picked: cards(byHand),
      fresh: cards(
        selectForShelf(fresh.filter((row) => !above.has(keyOf(row))).map(asCandidate), {
          most: IN_A_ROW,
          choosy,
        }),
      ),
      elsewhere: cards(
        selectForShelf(elsewhere.map(asCandidate), {
          most: IN_A_ROW,
          choosy: false,
          parts: {
            of: ({ venue }) => cityNamed(venue.city ?? '')?.name ?? venue.city ?? '',
            most: MOST_OF_CITY,
          },
        }),
      ),
      now,
    };
  }

  private find(now: Date, days: string[], here: SQL | undefined, soldOut: string[]) {
    return this.tenantDb.asPublic(async (tx) => {
      const toCome = gt(events.startsAt, now);
      const candidates = (where: SQL | undefined, manyCities = false) =>
        candidatesOf(tx, now, where, soldOut, manyCities);
      const { total, weekendTotal } = await howMany(
        tx,
        and(isOnExplore(now), here),
        isOn(startOfIndiaDay(days[0]!), startOfIndiaDay(days.at(-1)!, 1)),
      );
      const isFew = total < EVENTS_FOR_TOOLS;
      const weekend: Row[] = [];
      // What is on over the weekend, but began before, is no plan for Saturday
      if (!isFew) {
        for (const day of days) {
          weekend.push(
            ...(await candidates(
              and(
                here,
                toCome,
                gte(events.startsAt, startOfIndiaDay(day)),
                lt(events.startsAt, startOfIndiaDay(day, 1)),
              ),
            )),
          );
        }
      }
      return {
        all: total,
        ofWeekend: weekendTotal,
        weekend,
        // Also what runs already: an exhibition is worth an evening until its last
        picked: isFew ? [] : await candidates(and(here, isNotNull(events.pickedAt))),
        fresh: isFew
          ? []
          : await candidates(
              and(
                here,
                toCome,
                sql`${firstOnSale} > ${toTimestamptz(subMilliseconds(now, NEW_MS))}`,
              ),
            ),
        elsewhere: isFew && here ? await candidates(and(toCome, not(here)), true) : [],
      };
    });
  }
}

type Row = Awaited<ReturnType<typeof candidatesOf>>[number];

/** One of its dates stands for a series. */
const keyOf = ({ id, seriesId }: Pick<Row, 'id' | 'seriesId'>) => seriesId ?? id;

/** Those that have everything first, or a shelf of a large city could miss them behind many that do not. */
const candidatesOf = (
  tx: Tx,
  now: Date,
  where: SQL | undefined,
  soldOut: string[],
  manyCities: boolean,
) => {
  const best = sql`${isComplete} desc, ${events.startsAt}, ${events.id}`;
  const nthOf = (whose: SQLWrapper) =>
    sql<number>`row_number() over (partition by ${whose} order by ${best})`;
  const one = tx
    .select({ id: events.id, nth: nthOfSeries(soldOut).as('nth') })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(and(isOnExplore(now), where))
    .as('one');
  const ranked = tx
    .select({
      id: events.id,
      ofOrganizer: nthOf(events.orgId).as('of_organizer'),
      ofCity: nthOf(cityKey).as('of_city'),
    })
    .from(one)
    .innerJoin(events, eq(events.id, one.id))
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(eq(one.nth, 1))
    .as('ranked');
  return tx
    .select({ ...cardColumns(now), isComplete })
    .from(ranked)
    .innerJoin(events, eq(events.id, ranked.id))
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(organization, eq(organization.id, events.orgId))
    .where(
      and(lte(ranked.ofOrganizer, OF_ONE), manyCities ? lte(ranked.ofCity, OF_ONE) : undefined),
    )
    .orderBy(best)
    .limit(CANDIDATES);
};

const howMany = async (
  tx: Tx,
  where: SQL | undefined,
  atWeekend: SQL | undefined,
): Promise<{ total: number; weekendTotal: number }> => {
  const [found] = await tx
    .select({
      total: countOfSeries,
      weekendTotal: sql<number>`(count(distinct ${seriesKey}) filter (where ${atWeekend}))::int`,
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(where);
  return found!;
};
