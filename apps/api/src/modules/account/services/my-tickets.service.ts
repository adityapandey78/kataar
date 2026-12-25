import { Inject, Injectable } from '@nestjs/common';
import { subMilliseconds } from 'date-fns';
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, max, ne, or } from 'drizzle-orm';
import { DAY_MS, HOLD_STATUS, type MyTickets, REFUND_STATUS } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { ticketsInHold } from '@/common/db/hold-size.js';
import {
  checkouts,
  events,
  holds,
  organization,
  refunds,
  venues,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Clock } from '@/common/types/clock.js';
import { eventOfTicket } from '@/modules/tickets/helpers/event-of-ticket.js';
import { TicketsService } from '@/modules/tickets/services/tickets.service.js';

/** A settled refund is news for this long. */
const REFUND_NEWS_MS = 30 * DAY_MS;
// ponytail: the 20 stores bought from last, read one after another; page by store when buyers have more.
const STORES = 20;

/** What one person has bought or is buying, whichever store sold it. */
@Injectable()
export class MyTicketsService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly tickets: TicketsService,
  ) {}

  async of(userId: string): Promise<MyTickets> {
    const now = this.clock.now();
    const mine: MyTickets = { now, holds: [], tickets: [], refunds: [] };
    for (const { orgId, ...store } of await this.storesOf(userId)) {
      const [{ tickets }, open] = await Promise.all([
        this.tickets.wallet(orgId, userId),
        this.unfinished(orgId, userId, now),
      ]);
      mine.tickets.push(...tickets.map((ticket) => ({ ...ticket, store })));
      mine.holds.push(...open.holds.map((hold) => ({ ...hold, store })));
      mine.refunds.push(...open.refunds.map((refund) => ({ ...refund, store })));
    }
    return mine;
  }

  /** Every ticket began as a hold, so holds name every store. One that was only let go says nothing. */
  private storesOf(userId: string) {
    return this.tenantDb.asBuyer(userId, (tx) =>
      tx
        .select({ orgId: organization.id, name: organization.name, slug: organization.slug })
        .from(holds)
        .innerJoin(organization, eq(organization.id, holds.orgId))
        .where(
          and(
            eq(holds.buyerId, userId),
            or(
              inArray(holds.status, [HOLD_STATUS.ACTIVE, HOLD_STATUS.CONFIRMED]),
              isNotNull(holds.checkoutId),
            ),
          ),
        )
        .groupBy(organization.id)
        .orderBy(desc(max(holds.createdAt)))
        .limit(STORES),
    );
  }

  /** Seats waiting to be paid for, and money on its way back. */
  private unfinished(orgId: string, userId: string, now: Date) {
    return this.tenantDb.withTenant(orgId, async (tx) => ({
      holds: await tx
        .select({
          id: holds.id,
          event: eventOfTicket,
          tickets: ticketsInHold,
          totalMinor: holds.totalMinor,
          bookingFeeMinor: holds.bookingFeeMinor,
          currency: holds.currency,
          heldAt: holds.createdAt,
          expiresAt: holds.expiresAt,
        })
        .from(holds)
        .innerJoin(events, eq(events.id, holds.eventId))
        .innerJoin(venues, eq(venues.id, events.venueId))
        .where(
          and(
            eq(holds.buyerId, userId),
            eq(holds.status, HOLD_STATUS.ACTIVE),
            gt(holds.expiresAt, now),
            isNull(events.cancelledAt),
          ),
        )
        .orderBy(asc(holds.expiresAt)),
      refunds: await tx
        .select({
          id: refunds.id,
          event: eventOfTicket,
          reason: refunds.reason,
          status: refunds.status,
          amountMinor: refunds.amountMinor,
          currency: refunds.currency,
          createdAt: refunds.createdAt,
          updatedAt: refunds.updatedAt,
        })
        .from(refunds)
        .innerJoin(checkouts, eq(checkouts.id, refunds.checkoutId))
        .innerJoin(holds, eq(holds.id, checkouts.holdId))
        .innerJoin(events, eq(events.id, holds.eventId))
        .innerJoin(venues, eq(venues.id, events.venueId))
        .where(
          and(
            eq(holds.buyerId, userId),
            or(
              ne(refunds.status, REFUND_STATUS.SUCCEEDED),
              gt(refunds.updatedAt, subMilliseconds(now, REFUND_NEWS_MS)),
            ),
          ),
        )
        .orderBy(desc(refunds.id)),
    }));
  }
}
