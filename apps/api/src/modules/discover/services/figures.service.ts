import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, isNotNull, sql } from 'drizzle-orm';
import { listingCheck } from '@kataar/shared';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { DB, type Db } from '@/common/db/db.js';
import { stands, ticketsInHold } from '@/common/db/hold-size.js';
import { bookings, events, holds, organization, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { countOfSeries, listed, nthOfSeries } from '@/modules/discover/helpers/listed.js';
import { type SearchReport, SearchTally } from '@/modules/discover/services/search-tally.js';

const TOLD = 25;

export interface Figures {
  /** Tickets that buyers got online, paid or free. */
  sold: number;
  /** Of these, whose buyers had been on Explore first. */
  fromExplore: number;
  searches: SearchReport;
  listings: { listed: number; whole: number };
  /** What organizers call an event that fits none of our types. */
  words: { word: string; events: number }[];
}

/** Whether listing events is worth its work (`docs/listing/pm.md`, 10). For Kataar's own command, never for a request. */
@Injectable()
export class FiguresService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly tally: SearchTally,
  ) {}

  async since(moment: Date): Promise<Figures> {
    const now = this.clock.now();
    const { found, words } = await this.tenantDb.asPublic(async (tx) => {
      const rows = await tx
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
        .where(listed(now));
      const own = await tx
        .select({ word: sql<string>`min(${events.suggestedType})`, events: countOfSeries })
        .from(events)
        .where(and(isNotNull(events.suggestedType), gte(events.publishedAt, moment)))
        .groupBy(sql`lower(${events.suggestedType})`)
        .orderBy(desc(countOfSeries), sql`min(${events.suggestedType})`)
        .limit(TOLD);
      return { found: rows, words: own };
    });
    // A series is typed once, so it is one listing
    const listings = found.filter(({ nth }) => Number(nth) === 1);
    return {
      ...(await this.sold(moment)),
      searches: await this.tally.since(moment),
      listings: {
        listed: listings.length,
        whole: listings.filter((facts) => listingCheck(facts).every(({ isDone }) => isDone)).length,
      },
      words,
    };
  }

  // ponytail: one organization after the other, because their sales are nobody else's to read. A minute at some 10,000 of them; then a count by day.
  private async sold(moment: Date): Promise<{ sold: number; fromExplore: number }> {
    const all = { sold: 0, fromExplore: 0 };
    for (const { id } of await this.db.select({ id: organization.id }).from(organization)) {
      const [theirs] = await this.tenantDb.withTenant(id, (tx) =>
        tx
          .select({
            sold: sql<number>`coalesce(sum(${ticketsInHold}), 0)`.mapWith(Number),
            fromExplore:
              sql<number>`coalesce(sum(${ticketsInHold}) filter (where ${holds.fromExplore}), 0)`.mapWith(
                Number,
              ),
          })
          .from(holds)
          .innerJoin(bookings, eq(bookings.holdId, holds.id))
          .where(and(stands, isNotNull(holds.buyerId), gte(bookings.createdAt, moment))),
      );
      all.sold += theirs?.sold ?? 0;
      all.fromExplore += theirs?.fromExplore ?? 0;
    }
    return all;
  }
}
