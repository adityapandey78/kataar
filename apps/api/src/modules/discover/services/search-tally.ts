import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { subMilliseconds } from 'date-fns';
import { desc, eq, gte, lt, sql, sum } from 'drizzle-orm';
import { DAY_MS, indiaDay } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { DB } from '@/common/db/db.js';
import { emptySearches, searchDays } from '@/common/db/schema/index.js';
import type { Clock } from '@/common/types/clock.js';
import type { Db } from '@/common/types/db.js';
import type { SearchRecord } from '@/modules/discover/types/domain.js';
import type { EmptySearch, SearchReport } from '@/modules/discover/types/services.js';

/** However many people search, the database hears of it once in this time. What a process has not written when it dies is lost, and nobody misses it. */
const WRITE_MS = 10_000;
/** Strangers choose the words, so neither the memory nor the table may grow with them. */
const MAX_AT_ONCE = 200;
const MAX_A_DAY = 2_000;
const KEPT_MS = 90 * DAY_MS;
const MAX_REPORTED = 25;

/** Counts how often Explore finds nothing, and what was looked for then. */
@Injectable()
export class SearchTally implements OnModuleInit, OnApplicationShutdown {
  private readonly log = new Logger(SearchTally.name);
  private timer?: NodeJS.Timeout;
  private asked = 0;
  private foundNothing = 0;
  private empty = new Map<string, EmptySearch>();
  private cleanedOn = '';

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.flush(), WRITE_MS).unref();
  }

  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    await this.flush();
  }

  record(search: SearchRecord, eventsFound: number): void {
    this.asked++;
    if (eventsFound > 0) {
      return;
    }
    this.foundNothing++;
    const key = keyOf(search);
    const known = this.empty.get(key);
    if (known) {
      known.times++;
    } else if (this.empty.size < MAX_AT_ONCE) {
      this.empty.set(key, { ...search, times: 1 });
    }
  }

  /** Adds what was counted since the last time to the day. It is a count and no promise, so a failure loses it and stops nobody. */
  async flush(): Promise<void> {
    if (this.asked === 0) {
      return;
    }
    const { asked, foundNothing } = this;
    // In one order, so that two processes never wait for each other
    const emptySearchesByKey = [...this.empty].toSorted(([a], [b]) => (a < b ? -1 : 1));
    this.asked = this.foundNothing = 0;
    this.empty = new Map();

    const day = indiaDay(this.clock.now());
    await this.warnOnFailure('Searches of the last seconds were not counted', async () => {
      await this.addToDay(day, asked, foundNothing);
      if (emptySearchesByKey.length > 0) {
        await this.addEmptySearches(day, emptySearchesByKey);
      }
    });
    if (this.cleanedOn !== day) {
      await this.warnOnFailure('Old searches were not deleted', async () => {
        await this.deleteOldSearches();
        this.cleanedOn = day;
      });
    }
  }

  private async addToDay(day: string, asked: number, foundNothing: number): Promise<void> {
    await this.db
      .insert(searchDays)
      .values({ day, asked, foundNothing })
      .onConflictDoUpdate({
        target: searchDays.day,
        set: {
          asked: sql`${searchDays.asked} + excluded.asked`,
          foundNothing: sql`${searchDays.foundNothing} + excluded.found_nothing`,
        },
      });
  }

  /** On a full day what is there already goes on counting, or whoever fills the table in the morning would decide what we read. */
  private async addEmptySearches(day: string, searches: [string, EmptySearch][]): Promise<void> {
    const rowsOfDay = await this.db
      .select({ words: emptySearches.words, city: emptySearches.city, kind: emptySearches.kind })
      .from(emptySearches)
      .where(eq(emptySearches.day, day));
    const keysOfDay = new Set(rowsOfDay.map(keyOf));
    const newSearches = searches.filter(([key]) => !keysOfDay.has(key));
    const withoutRoom = new Set(newSearches.slice(Math.max(0, MAX_A_DAY - keysOfDay.size)));
    const rows = searches
      .filter((search) => !withoutRoom.has(search))
      .map(([, search]) => ({ day, ...search }));
    if (rows.length === 0) {
      return;
    }
    await this.db
      .insert(emptySearches)
      .values(rows)
      .onConflictDoUpdate({
        target: [emptySearches.day, emptySearches.words, emptySearches.city, emptySearches.kind],
        set: { times: sql`${emptySearches.times} + excluded.times` },
      });
  }

  private async deleteOldSearches(): Promise<void> {
    const oldestKept = indiaDay(subMilliseconds(this.clock.now(), KEPT_MS));
    await this.db.delete(emptySearches).where(lt(emptySearches.day, oldestKept));
  }

  /** The words of a failed query hold what people searched for, and a log is kept for longer than 90 days. */
  private async warnOnFailure(warning: string, work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error) {
      const { cause } = error as { cause?: { code?: string } };
      this.log.warn(`${warning}: ${cause?.code ?? 'no code'}`);
    }
  }

  /** For Kataar's own eyes. */
  async reportSince(start: Date): Promise<SearchReport> {
    const day = indiaDay(start);
    const [totals] = await this.db
      .select({
        asked: sum(searchDays.asked).mapWith(Number),
        foundNothing: sum(searchDays.foundNothing).mapWith(Number),
      })
      .from(searchDays)
      .where(gte(searchDays.day, day));
    const times = sum(emptySearches.times).mapWith(Number);
    const missing = await this.db
      .select({
        words: emptySearches.words,
        city: emptySearches.city,
        kind: emptySearches.kind,
        times,
      })
      .from(emptySearches)
      .where(gte(emptySearches.day, day))
      .groupBy(emptySearches.words, emptySearches.city, emptySearches.kind)
      .orderBy(desc(times), emptySearches.words, emptySearches.city, emptySearches.kind)
      .limit(MAX_REPORTED);
    return { asked: totals?.asked ?? 0, foundNothing: totals?.foundNothing ?? 0, missing };
  }
}

const keyOf = ({ words, city, kind }: SearchRecord) => JSON.stringify([words, city, kind]);
