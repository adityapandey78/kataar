import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { MINUTE_MS, PLACES_LEFT } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { capacityOf, events, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Clock } from '@/common/types/clock.js';
import { summarizeOtherDates } from '@/modules/discover/domain/series.js';
import { isOnExplore } from '@/modules/discover/helpers/on-explore.js';
import { PlacesLeftService } from '@/modules/discover/services/places-left.service.js';
import type { ComingDate } from '@/modules/discover/types/domain.js';
import type { Counted } from '@/modules/discover/types/helpers.js';
import type { Shown } from '@/modules/discover/types/services.js';

/** So long a date is passed over that was sold out. Somebody may give a ticket back. */
const REMEMBER_MS = 2 * MINUTE_MS;
/** Whoever has more on at once finds a card "sold out" now and then, although a later date has places. */
const MOST_REMEMBERED = 10_000;
/** The first question, and once more when it answered with a date that is sold out. The third is for one that sold out in between. */
const MOST_ROUNDS = 3;

/** Which date stands for its series on a card: the first with places. How many are left is no public fact, so no query can ask for it. */
@Injectable()
export class ChosenDatesService {
  /** Dates of series without a place, and until when we believe it. In each process: it costs one more question after a restart. */
  private readonly soldOut = new Map<string, number>();

  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly placesLeft: PlacesLeftService,
  ) {}

  /** `ask` gets the dates to pass over, and is asked again when it answered with one that has turned out to be sold out. */
  async chooseDates<Answer>(
    ask: (soldOut: string[]) => Promise<Answer>,
    shownIn: (answer: Answer) => Shown[],
  ): Promise<{ answer: Answer; counted: Map<string, Counted> }> {
    for (let round = 1; ; round++) {
      const known = this.known();
      const answer = await ask(known);
      const shown = shownIn(answer);
      const dates = await this.datesOf(shown);
      const left = await this.placesLeft.countPlacesLeft([
        ...new Map([...shown, ...dates].map((house) => [house.id, house])).values(),
      ]);
      const isGone = ({ id }: { id: string }) => left.get(id) === PLACES_LEFT.NONE;
      this.remember(dates.filter(isGone));
      if (
        round < MOST_ROUNDS &&
        shown.some((one) => one.seriesId !== null && isGone(one) && !known.includes(one.id))
      ) {
        continue;
      }

      const ofSeries = Map.groupBy(dates, ({ seriesId }) => seriesId);
      const counted = shown.map(({ id, seriesId }): [string, Counted] => {
        const theirs = (ofSeries.get(seriesId) ?? []).map((date): ComingDate => ({
          ...date,
          hasPlaces: !isGone(date),
        }));
        const own = theirs.find((date) => date.id === id);
        return [
          id,
          {
            left: left.get(id)!,
            series: seriesId && own ? { id: seriesId, ...summarizeOtherDates(own, theirs) } : null,
            days: [...new Set(theirs.map(({ day }) => day))],
          },
        ];
      });
      return { answer, counted: new Map(counted) };
    }
  }

  /** All coming dates of these events' series. */
  private async datesOf(shown: Shown[]) {
    const ids = [...new Set(shown.flatMap(({ seriesId }) => seriesId ?? []))];
    if (ids.length === 0) {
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
        .where(and(isOnExplore(this.clock.now()), inArray(events.seriesId, ids)))
        .orderBy(events.startsAt, events.id),
    );
  }

  private known(): string[] {
    const now = this.clock.now().getTime();
    for (const [id, until] of this.soldOut) {
      if (until <= now) {
        this.soldOut.delete(id);
      }
    }
    return [...this.soldOut.keys()];
  }

  private remember(dates: { id: string }[]): void {
    const until = this.clock.now().getTime() + REMEMBER_MS;
    for (const { id } of dates) {
      if (this.soldOut.size < MOST_REMEMBERED) {
        this.soldOut.set(id, until);
      }
    }
  }
}
