import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, eq, exists, gt, inArray, isNull, lte, notExists, or, sql } from 'drizzle-orm';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import type { Tx } from '@/common/db/db.js';
import { houseOf } from '@/common/db/free-places.js';
import { stands, waiting } from '@/common/db/hold-size.js';
import { oneAtATime } from '@/common/db/one-at-a-time.js';
import { bookings, holds, ticketWaits } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { describeError } from '@/common/errors/describe-error.js';
import { queueMail } from '@/common/mail/queue-mail.js';
import { HEAD_START_MS, keepWatch, mayHear, ONCE_IN_MS, restedPlaces, type Watch } from '@/worker/domain/places-back.js';
import { pause, untilStopped } from '@/worker/helpers/until-stopped.js';

const LOOK_AGAIN_MS = 10 * 1000;

interface Waited {
  orgId: string;
  eventId: string;
}

/**
 * Tells people who wait for a sold out event that places came back. It counts, and nobody reports to it: holding and giving back
 * tickets cost what they cost before, and only events that somebody waits for are counted at all.
 * ponytail: one event after another, a few milliseconds each. With thousands that are waited for, a look takes longer and places are noticed later; share them out between workers then.
 */
@Injectable()
export class PlacesBack {
  private readonly logger = new Logger('PlacesBack');
  /** By event. In memory: a worker that starts again begins to watch again, and tells half a minute later. */
  private watched = new Map<string, Watch>();

  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
  ) {}

  run(signal: AbortSignal): Promise<void> {
    return untilStopped(signal, this.logger, async () => {
      await this.look();
      await pause(LOOK_AGAIN_MS, signal);
    });
  }

  async look(): Promise<void> {
    const waited: Waited[] = await this.tenantDb.asKataar(null, (tx) => tx.selectDistinct({ orgId: ticketWaits.orgId, eventId: ticketWaits.eventId }).from(ticketWaits));
    const watched = new Map<string, Watch>();
    for (const event of waited) {
      try {
        const watch = await this.lookAt(event, this.watched.get(event.eventId) ?? null);
        if (watch) watched.set(event.eventId, watch);
      } catch (error) {
        // The others do not wait for it
        this.logger.error(`Event ${event.eventId} is counted again later: ${describeError(error)}`);
      }
    }
    this.watched = watched;
  }

  /** What to remember until the next look, if anything. */
  private lookAt({ orgId, eventId }: Waited, before: Watch | null): Promise<Watch | null> {
    return this.tenantDb.asKataar(orgId, async (tx) => {
      const now = this.clock.now();
      const house = await houseOf(tx, eventId, now);
      if (!house || house.isOver) {
        await tx.delete(ticketWaits).where(eq(ticketWaits.eventId, eventId));
        return null;
      }
      // Nobody could buy them. Sales may open again, and then people still want to know
      if (!house.isSelling) return null;
      if (house.free <= 0) await this.waitAgain(tx, eventId, now);
      const watch = keepWatch(before, house.free, now);
      const places = restedPlaces(watch, now, house.hasQueue);
      if (places === 0) return watch;
      await this.tell(tx, { orgId, eventId }, places, now);
      return null;
    });
  }

  /** Sold out again: whoever was told and did not get one has a turn again. Only once their mail has gone out, which looks at this. */
  private async waitAgain(tx: Tx, eventId: string, now: Date): Promise<void> {
    await tx.update(ticketWaits).set({ waits: true }).where(and(eq(ticketWaits.eventId, eventId), eq(ticketWaits.waits, false), lte(ticketWaits.toldAt, before(now, HEAD_START_MS))));
  }

  /** Who is told is written down with their mail, so a worker that stops halfway has told nobody, and a second one finds it done. */
  private async tell(tx: Tx, { orgId, eventId }: Waited, places: number, now: Date): Promise<void> {
    await oneAtATime(tx, `waits:${eventId}`);
    const theirs = tx.select({ one: sql`1` }).from(holds).leftJoin(bookings, eq(bookings.holdId, holds.id)).where(and(eq(holds.eventId, eventId), eq(holds.buyerId, ticketWaits.userId), stands));
    await tx.delete(ticketWaits).where(and(eq(ticketWaits.eventId, eventId), exists(theirs)));

    const toldJustNow = await tx.$count(ticketWaits, and(eq(ticketWaits.eventId, eventId), gt(ticketWaits.toldAt, before(now, HEAD_START_MS))));
    const most = mayHear(places, toldJustNow);
    if (most === 0) return;
    const holding = tx.select({ one: sql`1` }).from(holds).where(and(eq(holds.eventId, eventId), eq(holds.buyerId, ticketWaits.userId), waiting(now)));
    const next = await tx
      .select({ userId: ticketWaits.userId })
      .from(ticketWaits)
      .where(and(eq(ticketWaits.eventId, eventId), ticketWaits.waits, or(isNull(ticketWaits.toldAt), lte(ticketWaits.toldAt, before(now, ONCE_IN_MS))), notExists(holding)))
      // Whoever never heard comes before whoever did, and each group in the order they asked
      .orderBy(sql`${ticketWaits.toldAt} nulls first`, asc(ticketWaits.askedAt), asc(ticketWaits.userId))
      .limit(most);
    if (next.length === 0) return;
    const people = next.map(({ userId }) => userId);
    await tx.update(ticketWaits).set({ waits: false, toldAt: now }).where(and(eq(ticketWaits.eventId, eventId), inArray(ticketWaits.userId, people)));
    await queueMail(tx, now, ...people.map((userId) => ({ kind: 'waiter.places_back' as const, orgId, eventId, userId })));
  }
}

const before = (now: Date, ms: number) => new Date(now.getTime() - ms);
