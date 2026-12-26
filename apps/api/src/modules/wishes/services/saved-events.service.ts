import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { MAX_SAVED_EVENTS, WISH_ERROR } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { isOver } from '@/common/db/event-times.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { events, savedEvents } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import type { Clock } from '@/common/types/clock.js';
import { makeRoom } from '@/modules/wishes/repositories/make-room.js';
import { WishesService } from '@/modules/wishes/services/wishes.service.js';

/** The events somebody keeps to look at again. */
@Injectable()
export class SavedEventsService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly wishes: WishesService,
  ) {}

  async save(userId: string, eventId: string): Promise<void> {
    const now = this.clock.now();
    const event = firstOrNotFound(
      await this.tenantDb.asPublic((tx) =>
        tx
          .select({ isOver: isOver(now) })
          .from(events)
          .where(eq(events.id, eventId)),
      ),
      'Event',
    );
    if (event.isOver) {
      throw new ConflictError(
        WISH_ERROR.OVER,
        'This event is over, so there is nothing to save it for.',
      );
    }

    const { saved } = await this.wishes.list(userId);
    const overEventIds = saved.length < MAX_SAVED_EVENTS ? [] : await this.wishes.findOver(saved);
    await this.tenantDb.asBuyer(userId, async (tx) => {
      await makeRoom(tx, savedEvents, {
        userId,
        eventId,
        maxEvents: MAX_SAVED_EVENTS,
        overEventIds,
        fullMessage: `You have saved ${MAX_SAVED_EVENTS} events, which is the most. Take one off your list first.`,
      });
      await tx.insert(savedEvents).values({ userId, eventId, savedAt: now }).onConflictDoNothing();
    });
  }

  async remove(userId: string, eventId: string): Promise<void> {
    await this.tenantDb.asBuyer(userId, (tx) =>
      tx
        .delete(savedEvents)
        .where(and(eq(savedEvents.userId, userId), eq(savedEvents.eventId, eventId))),
    );
  }
}
