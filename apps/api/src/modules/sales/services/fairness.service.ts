import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, isNotNull, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { type FairnessReport, roomKeys } from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { assertEventExists } from '@/common/db/first-or-not-found.js';
import { isSoldAndNotCancelled, ticketsInHold } from '@/common/db/hold-size.js';
import { bookings, holds } from '@/common/db/schema/index.js';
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

  async loadReport({ orgId }: Principal, eventId: string): Promise<FairnessReport> {
    // First of all, since the other two know nothing of organizations
    const byTickets = await this.countBuyersByTickets(orgId, eventId);
    const [check, waits] = await Promise.all([
      this.botCheck.loadFigures(eventId),
      this.loadWaits(eventId),
    ]);
    return { byTickets, check, waits };
  }

  private countBuyersByTickets(
    orgId: string,
    eventId: string,
  ): Promise<FairnessReport['byTickets']> {
    return this.tenantDb.forReport(orgId, async (tx) => {
      await assertEventExists(tx, eventId);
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
  }

  /** How many people waited how many minutes, counted by the gate. */
  private async loadWaits(eventId: string): Promise<FairnessReport['waits']> {
    const peopleByMinutes = await this.valkey.hgetall(roomKeys(eventId).waits);
    const waits = Object.entries(peopleByMinutes).map(([minutes, people]) => ({
      minutes: Number(minutes),
      people: Number(people),
    }));
    return waits.length === 0 ? null : waits.toSorted((a, b) => a.minutes - b.minutes);
  }
}
