import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, not } from 'drizzle-orm';
import type { WishedEvents, Wishes } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { isCancelled, isOver, publicStatus } from '@/common/db/event-times.js';
import {
  events,
  organization,
  savedEvents,
  ticketWaits,
  venues,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Clock } from '@/common/types/clock.js';
import { toCard, cardColumns } from '@/modules/discover/helpers/cards.js';
import { PlacesLeftService } from '@/modules/discover/services/places-left.service.js';

/** What somebody has saved or waits for, whichever store it is in. */
@Injectable()
export class WishesService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly placesLeft: PlacesLeftService,
    private readonly storage: MediaStorage,
  ) {}

  list(userId: string): Promise<Wishes> {
    return this.tenantDb.asBuyer(userId, async (tx) => {
      const saved = await tx
        .select({ id: savedEvents.eventId })
        .from(savedEvents)
        .where(eq(savedEvents.userId, userId));
      const waits = await tx
        .select({ id: ticketWaits.eventId })
        .from(ticketWaits)
        .where(and(eq(ticketWaits.userId, userId), not(ticketWaits.stopped)));
      return { saved: saved.map(({ id }) => id), waits: waits.map(({ id }) => id) };
    });
  }

  /** Only what is not over. Nobody has to tidy up here. */
  async listEvents(userId: string): Promise<WishedEvents> {
    const now = this.clock.now();
    const { saved, waits } = await this.list(userId);
    const coming = await this.tenantDb.asPublic((tx) =>
      tx
        .select({ ...cardColumns(now), status: publicStatus(now), cancelled: isCancelled })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .innerJoin(organization, eq(organization.id, events.orgId))
        .where(and(inArray(events.id, [...new Set([...saved, ...waits])]), not(isOver(now))))
        .orderBy(asc(events.startsAt), asc(events.id)),
    );
    const placesLeft = await this.placesLeft.countPlacesLeft(coming);
    return {
      events: coming.map((event) => ({
        ...toCard(event, { left: placesLeft.get(event.id)!, series: null }, this.storage),
        saved: saved.includes(event.id),
        waits: waits.includes(event.id),
        cancelled: event.cancelled,
      })),
      now,
    };
  }

  async findOver(eventIds: string[]): Promise<string[]> {
    const coming = await this.tenantDb.asPublic((tx) =>
      tx
        .select({ id: events.id })
        .from(events)
        .where(and(inArray(events.id, eventIds), not(isOver(this.clock.now())))),
    );
    const comingIds = new Set(coming.map(({ id }) => id));
    return eventIds.filter((id) => !comingIds.has(id));
  }
}
