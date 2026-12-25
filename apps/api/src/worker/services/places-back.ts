import { Inject, Injectable, Logger } from '@nestjs/common';
import { subMilliseconds } from 'date-fns';
import {
  and,
  asc,
  eq,
  exists,
  gt,
  inArray,
  isNull,
  lte,
  not,
  notExists,
  or,
  sql,
} from 'drizzle-orm';
import { CLOCK } from '@/common/clock/clock.js';
import { MAIL_KIND } from '@/common/constants/mails.js';
import { isCancelled, isOver } from '@/common/db/event-times.js';
import { vacanciesOf } from '@/common/db/free-places.js';
import { isSoldAndNotCancelled, isActiveHold } from '@/common/db/hold-size.js';
import { lockUntilCommit } from '@/common/db/lock-until-commit.js';
import { bookings, events, holds, ticketWaits } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { describeError } from '@/common/errors/describe-error.js';
import { queueMail } from '@/common/mail/queue-mail.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx, Vacancy } from '@/common/types/db.js';
import {
  HEAD_START_MS,
  keepWatch,
  lookAgainIn,
  mayHear,
  ONCE_IN_MS,
  restedPlaces,
} from '@/worker/domain/places-back.js';
import { pause, untilStopped } from '@/worker/helpers/until-stopped.js';
import type { Watch } from '@/worker/types/domain.js';

/**
 * Tells people who wait for a sold out event that places came back. It counts, and nobody reports to it: holding and giving back
 * tickets cost what they cost before, and only events that somebody waits for are counted at all.
 * ponytail: every worker looks at all of them, one organization after another, and a count takes 0.15 s for 50,000 places (`docs/benchmarks/phase-6.5.md`).
 * With many such events it looks less often by itself; then share them out between workers, or count seats instead of holds.
 */
@Injectable()
export class PlacesBack {
  private readonly logger = new Logger('PlacesBack');
  /** By event. In memory: a worker that starts again begins to watch again, for half a minute, or for 12 with a waiting room. */
  private watched = new Map<string, Watch>();

  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
  ) {}

  run(signal: AbortSignal): Promise<void> {
    return untilStopped(signal, this.logger, async () => {
      const started = performance.now();
      await this.checkWaitedEvents(signal);
      await pause(lookAgainIn(performance.now() - started), signal);
    });
  }

  /** `signal` ends it between two organizations or events. */
  async checkWaitedEvents(signal?: AbortSignal): Promise<void> {
    const waited = await this.tenantDb.asKataar(null, (tx) =>
      tx
        .select({
          orgId: ticketWaits.orgId,
          eventId: ticketWaits.eventId,
          isWaitedFor: sql<boolean>`bool_or(not ${ticketWaits.stopped})`,
        })
        .from(ticketWaits)
        .groupBy(ticketWaits.orgId, ticketWaits.eventId),
    );
    // The others do not wait for one that fails
    const later = (what: string) => (error: unknown) =>
      this.logger.error(`${what} is counted again later: ${describeError(error)}`);
    const watched = new Map<string, Watch>();
    for (const [orgId, theirs] of Map.groupBy(waited, (event) => event.orgId)) {
      if (signal?.aborted) {
        return;
      }
      try {
        const vacancies = await this.count(
          orgId,
          theirs.filter(({ isWaitedFor }) => isWaitedFor).map(({ eventId }) => eventId),
        );
        for (const [eventId, { free, hasQueue }] of vacancies) {
          if (signal?.aborted) {
            return;
          }
          const now = this.clock.now();
          const watch = keepWatch(this.watched.get(eventId) ?? null, free, now);
          const places = restedPlaces(watch, now, hasQueue);
          if (places > 0) {
            await this.tenantDb
              .asKataar(orgId, (tx) => this.tell(tx, { orgId, eventId }, places, now))
              .catch(later(`Event ${eventId}`));
          } else if (watch) {
            watched.set(eventId, watch);
          }
        }
      } catch (error) {
        later(`Organization ${orgId}`)(error);
      }
    }
    this.watched = watched;
  }

  /** Those of one organization that people could buy for, in one call. Whoever waited for one that is over or cancelled is let go. */
  private count(orgId: string, eventIds: string[]): Promise<Map<string, Vacancy>> {
    return this.tenantDb.asKataar(orgId, async (tx) => {
      const now = this.clock.now();
      const over = tx
        .select({ id: events.id })
        .from(events)
        .where(and(eq(events.orgId, orgId), or(isOver(now), isCancelled)));
      await tx
        .delete(ticketWaits)
        .where(and(eq(ticketWaits.orgId, orgId), inArray(ticketWaits.eventId, over)));
      // Sales that are closed may open again, and then people still want to know
      const selling = new Map(
        [...(await vacanciesOf(tx, eventIds, now))].filter(([, { isSelling }]) => isSelling),
      );
      const soldOut = [...selling].filter(([, { free }]) => free <= 0).map(([id]) => id);
      if (soldOut.length > 0) {
        await this.waitAgain(tx, soldOut, now);
      }
      return selling;
    });
  }

  /** Sold out again: whoever was told and did not get one has a turn again. Only once their mail has gone out, which looks at this. */
  private async waitAgain(tx: Tx, eventIds: string[], now: Date): Promise<void> {
    await tx
      .update(ticketWaits)
      .set({ waits: true })
      .where(
        and(
          inArray(ticketWaits.eventId, eventIds),
          eq(ticketWaits.waits, false),
          lte(ticketWaits.toldAt, subMilliseconds(now, HEAD_START_MS)),
        ),
      );
  }

  /** Who is told is written down with their mail, so a worker that stops halfway has told nobody, and a second one finds it done. */
  private async tell(
    tx: Tx,
    { orgId, eventId }: { orgId: string; eventId: string },
    places: number,
    now: Date,
  ): Promise<void> {
    await lockUntilCommit(tx, `waits:${eventId}`);
    const theirs = tx
      .select({ one: sql`1` })
      .from(holds)
      .leftJoin(bookings, eq(bookings.holdId, holds.id))
      .where(
        and(
          eq(holds.eventId, eventId),
          eq(holds.buyerId, ticketWaits.userId),
          isSoldAndNotCancelled,
        ),
      );
    await tx.delete(ticketWaits).where(and(eq(ticketWaits.eventId, eventId), exists(theirs)));

    const toldJustNow = await tx.$count(
      ticketWaits,
      and(
        eq(ticketWaits.eventId, eventId),
        gt(ticketWaits.toldAt, subMilliseconds(now, HEAD_START_MS)),
      ),
    );
    const most = mayHear(places, toldJustNow);
    if (most === 0) {
      return;
    }
    const holding = tx
      .select({ one: sql`1` })
      .from(holds)
      .where(
        and(eq(holds.eventId, eventId), eq(holds.buyerId, ticketWaits.userId), isActiveHold(now)),
      );
    const next = await tx
      .select({ userId: ticketWaits.userId })
      .from(ticketWaits)
      .where(
        and(
          eq(ticketWaits.eventId, eventId),
          ticketWaits.waits,
          not(ticketWaits.stopped),
          or(isNull(ticketWaits.toldAt), lte(ticketWaits.toldAt, subMilliseconds(now, ONCE_IN_MS))),
          notExists(holding),
        ),
      )
      // Whoever never heard comes before whoever did, and each group in the order they asked
      .orderBy(
        sql`${ticketWaits.toldAt} nulls first`,
        asc(ticketWaits.askedAt),
        asc(ticketWaits.userId),
      )
      .limit(most);
    if (next.length === 0) {
      return;
    }
    const people = next.map(({ userId }) => userId);
    await tx
      .update(ticketWaits)
      .set({ waits: false, toldAt: now })
      .where(and(eq(ticketWaits.eventId, eventId), inArray(ticketWaits.userId, people)));
    await queueMail(
      tx,
      now,
      ...people.map((userId) => ({ kind: MAIL_KIND.WAITER_PLACES_BACK, orgId, eventId, userId })),
    );
  }
}
