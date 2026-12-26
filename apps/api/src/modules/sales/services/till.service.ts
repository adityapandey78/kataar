import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, lt, or, sql } from 'drizzle-orm';
import { indiaDay, PERMISSION, type TillView } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { ticketsInHold } from '@/common/db/hold-size.js';
import { bookings, events, holds } from '@/common/db/schema/index.js';
import { sumWhere } from '@/common/db/sum-where.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Clock } from '@/common/types/clock.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { periodOf } from '@/modules/sales/domain/period.js';
import type { TillQueryDto } from '@/modules/sales/dto/report-query.dto.js';
import { isBoxOfficeOrder } from '@/modules/sales/repositories/receipts.js';

/** What has to be in the till at the end of a day, by the way it was paid. */
@Injectable()
export class TillService {
  constructor(
    private readonly tenantDb: TenantDb,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  loadTill(
    principal: Principal,
    { day = indiaDay(this.clock.now()), eventId }: TillQueryDto,
  ): Promise<TillView> {
    assertCan(principal, PERMISSION.ORDER_READ);
    const { start, end } = periodOf({ from: day, to: day });
    const isSoldThatDay = and(gte(bookings.createdAt, start), lt(bookings.createdAt, end));
    // Nobody stood at the till for an event that was called off: its organizer gives that money back in their own time
    const isReturnedThatDay = and(
      gte(bookings.cancelledAt, start),
      lt(bookings.cancelledAt, end),
      sql`(${events.cancelledAt} is null or ${bookings.cancelledAt} < ${events.cancelledAt})`,
    );
    return this.tenantDb.forReport(principal.orgId, async (tx) => {
      const ways = await tx
        .select({
          paidBy: bookings.paidBy,
          currency: bookings.currency,
          orders: sumWhere(sql`1`, isSoldThatDay),
          tickets: sumWhere(ticketsInHold, isSoldThatDay),
          soldMinor: sumWhere(sql`${bookings.totalMinor}`, isSoldThatDay),
          returnedMinor: sumWhere(sql`${bookings.totalMinor}`, isReturnedThatDay),
        })
        .from(bookings)
        .innerJoin(holds, eq(holds.id, bookings.holdId))
        .innerJoin(events, eq(events.id, bookings.eventId))
        .where(
          and(
            isBoxOfficeOrder,
            or(isSoldThatDay, isReturnedThatDay),
            eventId === undefined ? undefined : eq(bookings.eventId, eventId),
          ),
        )
        .groupBy(bookings.currency, bookings.paidBy)
        // In the order of `PAID_BY`, and what nobody said at the end
        .orderBy(asc(bookings.currency), asc(bookings.paidBy));
      return { day, ways };
    });
  }
}
