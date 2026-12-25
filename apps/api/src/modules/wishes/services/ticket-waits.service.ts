import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { MAX_TICKET_WAITS } from '@kataar/shared';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { houseOf } from '@/common/db/free-places.js';
import { events, ticketWaits } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import { roomForOne } from '@/modules/wishes/helpers/room-for-one.js';
import { WishesService } from '@/modules/wishes/services/wishes.service.js';

/** Who wants to hear when places of a sold out event come back. The worker tells them (`PlacesBack`). */
@Injectable()
export class TicketWaitsService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly wishes: WishesService,
  ) {}

  /** Asked again, they keep their place among those who wait. */
  async wait(userId: string, eventId: string): Promise<void> {
    const now = this.clock.now();
    const [event] = await this.tenantDb.asPublic((tx) => tx.select({ orgId: events.orgId }).from(events).where(eq(events.id, eventId)));
    if (!event) throw new NotFoundException('Event not found');
    const { orgId } = event;
    // Counted now and not taken from the list on Explore, which remembers it for half a minute and may not know yet that it is sold out
    const house = await this.tenantDb.withTenant(orgId, (tx) => houseOf(tx, eventId, now));
    if (!house) throw new NotFoundException('Event not found');
    if (house.isOver) throw new ConflictError('wish.over', 'This event is over, so no tickets come back.');
    if (!house.isSelling) throw new ConflictError('wait.not_selling', 'No tickets are sold for this event right now, so there is nothing to wait for.');
    if (house.free > 0) throw new ConflictError('wait.has_places', 'There are places right now. Choose yours on the page of the event.');

    const { waits } = await this.wishes.of(userId);
    const over = waits.length < MAX_TICKET_WAITS ? [] : await this.wishes.over(waits);
    await this.tenantDb.asBuyer(userId, async (tx) => {
      await roomForOne(tx, ticketWaits, { userId, eventId, most: MAX_TICKET_WAITS, over, full: `You wait for ${MAX_TICKET_WAITS} events already, which is the most. Stop one of them first.` });
      await tx.insert(ticketWaits).values({ orgId, userId, eventId, askedAt: now }).onConflictDoNothing();
    });
  }

  async stop(userId: string, eventId: string): Promise<void> {
    await this.tenantDb.asBuyer(userId, (tx) => tx.delete(ticketWaits).where(and(eq(ticketWaits.userId, userId), eq(ticketWaits.eventId, eventId))));
  }

  /** From the link in a mail, by whoever holds it. A code that is not known has been used before, and what it asks for is so. */
  async stopByCode(code: string): Promise<void> {
    await this.tenantDb.asKataar(null, (tx) => tx.delete(ticketWaits).where(eq(ticketWaits.stopCode, code)));
  }
}
