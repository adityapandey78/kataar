import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { MAX_TICKET_WAITS, WAIT_ERROR, WISH_ERROR } from '@kataar/shared';
import { InFlightLoads } from '@/common/cache/in-flight-loads.js';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { CLOCK } from '@/common/clock/clock.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { vacanciesOf } from '@/common/db/free-places.js';
import { isSoldAndNotCancelled } from '@/common/db/hold-size.js';
import { bookings, events, holds, ticketWaits } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import { assertNotTooOften } from '@/common/http/rate-limit.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx, Vacancy } from '@/common/types/db.js';
import { ENV, type Env } from '@/config/env.js';
import { BotCheck } from '@/modules/shield/services/bot-check.js';
import { makeRoom } from '@/modules/wishes/repositories/make-room.js';
import { WishesService } from '@/modules/wishes/services/wishes.service.js';

/** Of one person. Nobody has that many sold out events to press on, and each press may count one. */
const REQUESTS_PER_MINUTE = 30;

/** Who wants to hear when places of a sold out event come back. The worker tells them (`PlacesBack`). */
@Injectable()
export class TicketWaitsService {
  /** An event that sells out has thousands press at once, and a count reads all of its holds. */
  private readonly counting = new InFlightLoads<Vacancy>();

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(VALKEY) private readonly valkey: Redis,
    private readonly tenantDb: TenantDb,
    private readonly botCheck: BotCheck,
    private readonly wishes: WishesService,
  ) {}

  /** Asked again, they keep their place among those who wait, also when they had stopped it. `check` as for a hold. */
  async wait(userId: string, eventId: string, check?: string): Promise<void> {
    await assertNotTooOften(this.valkey, this.env, {
      key: `wait:${userId}`,
      limit: REQUESTS_PER_MINUTE,
      message: 'You have asked for this many times in a minute. Wait a minute, then try again.',
    });
    const { waits } = await this.wishes.list(userId);
    if (waits.includes(eventId)) {
      return;
    }

    const { orgId } = firstOrNotFound(
      await this.tenantDb.asPublic((tx) =>
        tx.select({ orgId: events.orgId }).from(events).where(eq(events.id, eventId)),
      ),
      'Event',
    );
    await this.botCheck.requirePassed(eventId, userId, check);
    const now = this.clock.now();
    assertWorthWaiting(await this.countVacancy(orgId, eventId, now));

    const overEventIds = waits.length < MAX_TICKET_WAITS ? [] : await this.wishes.findOver(waits);
    await this.tenantDb.asKataar(orgId, async (tx) => {
      await assertHasNoTickets(tx, userId, eventId);
      await makeRoom(tx, ticketWaits, {
        userId,
        eventId,
        maxEvents: MAX_TICKET_WAITS,
        overEventIds,
        fullMessage: `You wait for ${MAX_TICKET_WAITS} events already, which is the most. Stop one of them first.`,
      });
      await tx
        .insert(ticketWaits)
        .values({ orgId, userId, eventId, askedAt: now })
        .onConflictDoUpdate({
          target: [ticketWaits.eventId, ticketWaits.userId],
          set: { stopped: false },
        });
    });
  }

  /** Counted now and not taken from the list on Explore, which remembers it for half a minute and may not know yet that it is sold out. */
  private async countVacancy(
    orgId: string,
    eventId: string,
    now: Date,
  ): Promise<Vacancy | undefined> {
    const vacancies = await this.counting.of([eventId], (ids) =>
      this.tenantDb.withTenant(orgId, (tx) => vacanciesOf(tx, ids, now)),
    );
    return vacancies.get(eventId);
  }

  async stop(userId: string, eventId: string): Promise<void> {
    await this.tenantDb.asBuyer(userId, (tx) =>
      tx
        .update(ticketWaits)
        .set({ stopped: true })
        .where(and(eq(ticketWaits.userId, userId), eq(ticketWaits.eventId, eventId))),
    );
  }

  /** From the link in a mail, by whoever holds it. A code we do not know belongs to an event that is over, where nobody waits any more. */
  async stopByCode(code: string): Promise<void> {
    await this.tenantDb.asKataar(null, (tx) =>
      tx.update(ticketWaits).set({ stopped: true }).where(eq(ticketWaits.stopCode, code)),
    );
  }
}

const assertWorthWaiting = (vacancy: Vacancy | undefined): void => {
  if (!vacancy) {
    throw new NotFoundException('Event not found');
  }
  if (vacancy.isOver) {
    throw new ConflictError(WISH_ERROR.OVER, 'This event is over, so no tickets come back.');
  }
  if (!vacancy.isSelling) {
    throw new ConflictError(
      WAIT_ERROR.NOT_SELLING,
      'No tickets are sold for this event right now, so there is nothing to wait for.',
    );
  }
  if (vacancy.free > 0) {
    throw new ConflictError(
      WAIT_ERROR.HAS_PLACES,
      'This event is not sold out. Its page says when you can choose your places.',
    );
  }
};

const assertHasNoTickets = async (tx: Tx, userId: string, eventId: string): Promise<void> => {
  const [booking] = await tx
    .select({ id: bookings.id })
    .from(holds)
    .innerJoin(bookings, eq(bookings.holdId, holds.id))
    .where(and(eq(holds.eventId, eventId), eq(holds.buyerId, userId), isSoldAndNotCancelled))
    .limit(1);
  if (booking) {
    throw new ConflictError(
      WAIT_ERROR.HAS_TICKETS,
      'You have tickets for this event already. We write only to people who have none.',
    );
  }
};
