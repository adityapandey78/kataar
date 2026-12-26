import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, isNotNull, sql } from 'drizzle-orm';
import { listingCheck } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { DB } from '@/common/db/db.js';
import { isSoldAndNotCancelled, ticketsInHold } from '@/common/db/hold-size.js';
import { bookings, events, holds, organization, venues } from '@/common/db/schema/index.js';
import { sumWhere } from '@/common/db/sum-where.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Clock } from '@/common/types/clock.js';
import type { Db, Tx } from '@/common/types/db.js';
import { countOfSeries, isOnExplore, nthOfSeries } from '@/modules/discover/helpers/on-explore.js';
import { SearchTally } from '@/modules/discover/services/search-tally.js';
import type { Figures } from '@/modules/discover/types/services.js';

const MAX_WORDS = 25;

/** Whether listing events is worth its work (`docs/listing/pm.md`, 10). For Kataar's own command, never for a request. */
@Injectable()
export class FiguresService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly tally: SearchTally,
  ) {}

  async loadSince(start: Date): Promise<Figures> {
    const { listings, words } = await this.tenantDb.asPublic(async (tx) => ({
      listings: await countListings(tx, this.clock.now()),
      words: await findSuggestedTypes(tx, start),
    }));
    return {
      ...(await this.countSold(start)),
      searches: await this.tally.reportSince(start),
      listings,
      words,
    };
  }

  // ponytail: one organization after the other, because their sales are nobody else's to read. A minute at some 10,000 of them; then a count by day.
  private async countSold(start: Date): Promise<{ sold: number; fromExplore: number }> {
    const total = { sold: 0, fromExplore: 0 };
    for (const { id } of await this.db.select({ id: organization.id }).from(organization)) {
      const [ofOrganization] = await this.tenantDb.withTenant(id, (tx) =>
        tx
          .select({
            sold: sumWhere(ticketsInHold),
            fromExplore: sumWhere(ticketsInHold, sql`${holds.fromExplore}`),
          })
          .from(holds)
          .innerJoin(bookings, eq(bookings.holdId, holds.id))
          .where(
            and(isSoldAndNotCancelled, isNotNull(holds.buyerId), gte(bookings.createdAt, start)),
          ),
      );
      total.sold += ofOrganization?.sold ?? 0;
      total.fromExplore += ofOrganization?.fromExplore ?? 0;
    }
    return total;
  }
}

const countListings = async (tx: Tx, now: Date): Promise<Figures['listings']> => {
  const dates = await tx
    .select({
      type: events.type,
      category: events.category,
      suggestedType: events.suggestedType,
      hasPoster: sql<boolean>`${events.posterId} is not null`,
      aboutLength: sql<number>`length(coalesce(${events.description}, ''))`,
      address: venues.address,
      endIsSaid: sql<boolean>`${events.endsAt} is not null and not ${events.endIsGuess}`,
      ageIsSaid: sql<boolean>`${events.minAge} is not null or ${events.allAges}`,
      languages: events.languages,
      level: events.level,
      weather: events.weather,
      nth: nthOfSeries(),
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(isOnExplore(now));
  // A series is typed once, so it is one listing
  const listings = dates.filter(({ nth }) => Number(nth) === 1);
  const isWhole = (listing: (typeof listings)[number]) =>
    listingCheck(listing).every(({ isDone }) => isDone);
  return { listed: listings.length, whole: listings.filter(isWhole).length };
};

const findSuggestedTypes = (tx: Tx, start: Date): Promise<Figures['words']> =>
  tx
    .select({ word: sql<string>`min(${events.suggestedType})`, events: countOfSeries })
    .from(events)
    .where(and(isNotNull(events.suggestedType), gte(events.publishedAt, start)))
    .groupBy(sql`lower(${events.suggestedType})`)
    .orderBy(desc(countOfSeries), sql`min(${events.suggestedType})`)
    .limit(MAX_WORDS);
