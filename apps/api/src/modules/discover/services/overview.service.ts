import { Inject, Injectable } from '@nestjs/common';
import { asc, desc, eq, sql } from 'drizzle-orm';
import type { OnSaleGroup, OnSaleOverview } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { events, organization, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Clock } from '@/common/types/clock.js';
import {
  cityKey,
  countOfSeries,
  listed,
  nthOfSeries,
  seriesKey,
} from '@/modules/discover/helpers/listed.js';
import { tellsEnough } from '@/modules/discover/helpers/visits.js';
import { KeptAnswersService } from '@/modules/discover/services/kept-answers.service.js';

// ponytail: a sitemap holds 50,000 addresses, so with more events than this there have to be several. Explore gets a table of its own long before.
const MOST_EVENTS = 45_000;
/** More than all cities and kinds that have something on at once. Only organizers who make up places could reach it. */
const MOST_GROUPS = 5_000;

/** All that is on sale, whoever asks. The same for everybody, so it is counted once in a while however many people are typing. */
@Injectable()
export class OverviewService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly keptAnswers: KeptAnswersService,
  ) {}

  groups(): Promise<OnSaleGroup[]> {
    return this.keptAnswers.of({ all: 'groups' }, () =>
      this.tenantDb.asPublic((tx) =>
        tx
          .select({
            city: sql<string | null>`min(${venues.city})`,
            category: events.category,
            type: events.type,
            events: countOfSeries,
            outings: sql<number>`(count(distinct ${seriesKey}) filter (where ${tellsEnough}))::int`,
          })
          .from(events)
          .innerJoin(venues, eq(venues.id, events.venueId))
          .where(listed(this.clock.now()))
          .groupBy(cityKey, events.category, events.type)
          .orderBy(desc(countOfSeries), cityKey)
          .limit(MOST_GROUPS),
      ),
    );
  }

  async all(): Promise<OnSaleOverview> {
    // Waited for together: when one fails, an error of the other that nobody hears would end the process
    const [groups, addresses] = await Promise.all([this.groups(), this.addresses()]);
    return { groups, events: addresses };
  }

  private addresses(): Promise<OnSaleOverview['events']> {
    return this.keptAnswers.of({ all: 'events' }, () =>
      this.tenantDb.asPublic((tx) => {
        const one = tx
          .select({
            store: organization.slug,
            id: events.id,
            startsAt: events.startsAt,
            nth: nthOfSeries().as('nth'),
          })
          .from(events)
          .innerJoin(organization, eq(organization.id, events.orgId))
          .where(listed(this.clock.now()))
          .as('one');
        return tx
          .select({ store: one.store, id: one.id })
          .from(one)
          .where(eq(one.nth, 1))
          .orderBy(asc(one.startsAt), asc(one.id))
          .limit(MOST_EVENTS);
      }),
    );
  }
}
