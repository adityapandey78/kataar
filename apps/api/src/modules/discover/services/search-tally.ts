import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { desc, eq, gte, lt, sql, sum } from 'drizzle-orm';
import { indiaDay } from '@kataar/shared';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { DB, type Db } from '@/common/db/db.js';
import { emptySearches, searchDays } from '@/common/db/schema/index.js';
import type { SearchKept } from '@/modules/discover/domain/worth-keeping.js';

/** However many people search, the database hears of it once in this time. What a process has not written when it dies is lost, and nobody misses it. */
const WRITE_MS = 10_000;
/** Strangers choose the words, so neither the memory nor the table may grow with them. */
const MOST_AT_ONCE = 200;
const MOST_A_DAY = 2_000;
const KEPT_MS = 90 * 24 * 60 * 60 * 1000;
const TOLD = 25;

export interface SearchReport {
  asked: number;
  foundNothing: number;
  /** What was missing most often. */
  missing: (SearchKept & { times: number })[];
}

/** Counts how often Explore finds nothing, and what was looked for then. */
@Injectable()
export class SearchTally implements OnModuleInit, OnApplicationShutdown {
  private readonly log = new Logger(SearchTally.name);
  private timer?: NodeJS.Timeout;
  private asked = 0;
  private foundNothing = 0;
  private empty = new Map<string, SearchKept & { times: number }>();
  private cleanedOn = '';

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.write(), WRITE_MS).unref();
  }

  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    await this.write();
  }

  note(search: SearchKept, found: number): void {
    this.asked++;
    if (found > 0) {
      return;
    }
    this.foundNothing++;
    const key = keyOf(search);
    const before = this.empty.get(key);
    if (before) {
      before.times++;
    } else if (this.empty.size < MOST_AT_ONCE) {
      this.empty.set(key, { ...search, times: 1 });
    }
  }

  /** Adds what was counted since the last time to the day. It is a count and no promise, so a failure loses it and stops nobody. */
  async write(): Promise<void> {
    if (this.asked === 0) {
      return;
    }
    const { asked, foundNothing } = this;
    // In one order, so that two processes never wait for each other
    const empty = [...this.empty].toSorted(([a], [b]) => (a < b ? -1 : 1));
    this.asked = this.foundNothing = 0;
    this.empty = new Map();
    const day = indiaDay(this.clock.now());
    await this.orElse('Searches of the last seconds were not counted', async () => {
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
      if (empty.length === 0) {
        return;
      }
      const today = new Set(
        (
          await this.db
            .select({
              words: emptySearches.words,
              city: emptySearches.city,
              kind: emptySearches.kind,
            })
            .from(emptySearches)
            .where(eq(emptySearches.day, day))
        ).map(keyOf),
      );
      // On a full day what is there already goes on counting, or whoever fills the table in the morning would decide what we read
      let room = MOST_A_DAY - today.size;
      const kept = empty
        .filter(([key]) => today.has(key) || room-- > 0)
        .map(([, search]) => ({ day, ...search }));
      if (kept.length === 0) {
        return;
      }
      await this.db
        .insert(emptySearches)
        .values(kept)
        .onConflictDoUpdate({
          target: [emptySearches.day, emptySearches.words, emptySearches.city, emptySearches.kind],
          set: { times: sql`${emptySearches.times} + excluded.times` },
        });
    });
    if (this.cleanedOn === day) {
      return;
    }
    await this.orElse('Old searches were not deleted', async () => {
      await this.db
        .delete(emptySearches)
        .where(lt(emptySearches.day, indiaDay(new Date(this.clock.now().getTime() - KEPT_MS))));
      this.cleanedOn = day;
    });
  }

  /** The words of a failed query hold what people searched for, and a log is kept for longer than 90 days. */
  private async orElse(failed: string, work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error) {
      const { cause } = error as { cause?: { code?: string } };
      this.log.warn(`${failed}: ${cause?.code ?? 'no code'}`);
    }
  }

  /** For Kataar's own eyes. */
  async since(moment: Date): Promise<SearchReport> {
    const day = indiaDay(moment);
    const [all] = await this.db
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
      .limit(TOLD);
    return { asked: all?.asked ?? 0, foundNothing: all?.foundNothing ?? 0, missing };
  }
}

const keyOf = ({ words, city, kind }: SearchKept) => JSON.stringify([words, city, kind]);
