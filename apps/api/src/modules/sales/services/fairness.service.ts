import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, eq, isNotNull, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { type FairnessReport, roomKeys } from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { isSoldAndNotCancelled, ticketsInHold } from '@/common/db/hold-size.js';
import { bookings, events, holds } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Principal } from '@/common/types/principal.js';
import { BotCheck } from '@/modules/shield/services/bot-check.js';

/** Who got tickets, who was stopped at the check, and how long the others waited. */
@Injectable()
export class FairnessService {
  constructor(
    @Inject(VALKEY) private readonly valkey: Redis,
    private readonly tenantDb: TenantDb,
    private readonly botCheck: BotCheck,
  ) {}

  async report({ orgId }: Principal, eventId: string): Promise<FairnessReport> {
    // First of all, since the other two know nothing of organizations
    const byTickets = await this.tenantDb.forReport(orgId, async (tx) => {
      const [event] = await tx.select({ id: events.id }).from(events).where(eq(events.id, eventId));
      if (!event) {
        throw new NotFoundException('Event not found');
      }
      const buyers = tx
        .select({ tickets: sql<number>`sum(${ticketsInHold})::int`.as('tickets') })
        .from(holds)
        .innerJoin(bookings, eq(bookings.holdId, holds.id))
        .where(and(eq(holds.eventId, eventId), isNotNull(holds.buyerId), isSoldAndNotCancelled))
        .groupBy(holds.buyerId)
        .as('buyers');
      return tx
        .select({ tickets: buyers.tickets, buyers: count() })
        .from(buyers)
        .groupBy(buyers.tickets)
        .orderBy(buyers.tickets);
    });
    const [check, waits] = await Promise.all([this.botCheck.figures(eventId), this.waits(eventId)]);
    return { byTickets, check, waits };
  }

  /** Counted by the gate. */
  private async waits(eventId: string): Promise<FairnessReport['waits']> {
    const people = Object.entries(await this.valkey.hgetall(roomKeys(eventId).waits));
    if (people.length === 0) {
      return null;
    }
    return people
      .map(([minutes, number]) => ({ minutes: Number(minutes), people: Number(number) }))
      .toSorted((one, other) => one.minutes - other.minutes);
  }
}
