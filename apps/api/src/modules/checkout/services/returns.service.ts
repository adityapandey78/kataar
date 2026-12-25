import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { AUDIT_ACTION, REFUND_REASON } from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { CLOCK } from '@/common/clock/clock.js';
import { isCheckoutOfBooking } from '@/common/db/booking-payment.js';
import { movesSince } from '@/common/db/event-moves.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { bookings, checkouts, events, holds } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Clock } from '@/common/types/clock.js';
import type { Buyer } from '@/common/types/principal.js';
import { assertMayReturn } from '@/modules/checkout/domain/returns.js';
import { RefundsService } from '@/modules/checkout/services/refunds.service.js';

/** What a buyer gives back without asking anybody, because the event was given another date after they chose it. */
@Injectable()
export class ReturnsService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly refunds: RefundsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** The whole order, for all of its money. Pressed again, it only makes sure that the money is on its way. */
  async giveBack(buyer: Buyer, bookingId: string): Promise<void> {
    const { orgId, userId } = buyer;
    const refund = await this.tenantDb.withTenant(orgId, async (tx) => {
      const order = firstOrNotFound(
        await tx
          .select({
            cancelledAt: bookings.cancelledAt,
            checkoutId: checkouts.id,
            totalMinor: bookings.totalMinor,
            startsAt: events.startsAt,
            eventCancelledAt: events.cancelledAt,
            movedAt: movesSince(events.id, holds.id).lastAt.mapWith(events.startsAt),
          })
          .from(bookings)
          .innerJoin(holds, eq(holds.id, bookings.holdId))
          .innerJoin(events, eq(events.id, bookings.eventId))
          .leftJoin(checkouts, isCheckoutOfBooking)
          // Somebody else's order is not found, rather than forbidden
          .where(and(eq(bookings.id, bookingId), eq(holds.buyerId, userId))),
        'Order',
      );
      const { checkoutId, cancelledAt } = order;
      if (cancelledAt === null) {
        assertMayReturn(order, this.clock.now());
      }
      return this.refunds.cancelOrder(
        tx,
        orgId,
        { bookingId, checkoutId },
        {
          actor: auditActorFor(buyer),
          action: AUDIT_ACTION.BOOKING_RETURNED,
          reason: REFUND_REASON.BUYER_REQUEST,
        },
      );
    });
    if (refund) {
      await this.refunds.start(refund);
    }
  }
}
