import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import type { AuditActor } from '@/common/audit/audit.types.js';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { oneRow, type Tx } from '@/common/db/db.js';
import { bookings, eventSeats, gaBuckets, holds } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ConflictError, DomainError } from '@/common/errors/domain-error.js';
import { recordEvent } from '@/common/events/record-event.js';
import { queueMail } from '@/common/mail/queue-mail.js';
import type { Buyer, Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { cancelTickets, issueTickets } from '@/modules/tickets/services/issue-tickets.js';
import { assertConfirmable, assertNoOpenPayment, assertNotCancelled, assertNotStopped } from '@/modules/inventory/domain/hold-lifecycle.js';
import { quantitiesBySection } from '@/modules/inventory/domain/hold-request.js';
import { gaItemsOf, seatsStillHeldBy } from '@/modules/inventory/repositories/held-inventory.js';
import { haltOf, lockHold } from '@/modules/inventory/repositories/holds.js';
import { Admissions } from '@/modules/inventory/services/admissions.js';

/** Turns holds into sold bookings, and cancelled bookings back into inventory on sale. */
@Injectable()
export class BookingsService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly audit: AuditService,
    private readonly admissions: Admissions,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * Confirms a hold sold outside Kataar's payments: a box office sale or complimentary tickets. Money that does not
   * pass through Kataar is not in its ledger. A hold whose checkout is open waits for that payment instead.
   */
  confirm(principal: Principal, holdId: string) {
    assertCan(principal, 'sale.operate');
    return this.tenantDb.withTenant(principal.orgId, (tx) =>
      this.confirmInTransaction(tx, principal.orgId, holdId, auditActorFor(principal), null),
    );
  }

  /** Confirms a buyer's hold on free tickets, which has nothing to check out. */
  claimFree(buyer: Buyer, holdId: string) {
    return this.tenantDb.withTenant(buyer.orgId, async (tx) => {
      const hold = await lockHold(tx, holdId, buyer.userId);
      if (hold.totalMinor > 0) throw new DomainError('hold.not_free', 'These tickets have a price; pay for them through a checkout');
      return this.confirmInTransaction(tx, buyer.orgId, holdId, auditActorFor(buyer), null);
    });
  }

  /** Confirms a hold its checkout has been paid for, inside the checkout's transaction (with its ledger entry). */
  confirmForCheckout(tx: Tx, orgId: string, holdId: string, checkoutId: string) {
    return this.confirmInTransaction(tx, orgId, holdId, { type: 'system' }, checkoutId);
  }

  /** Cancels a sold booking and puts its seats and places back on sale, once. False if it was already cancelled. */
  async cancelBooking(tx: Tx, bookingId: string): Promise<boolean> {
    const [booking] = await tx
      .select({ orgId: bookings.orgId, eventId: bookings.eventId, holdId: bookings.holdId, cancelledAt: bookings.cancelledAt, seatIds: holds.seatIds })
      .from(bookings)
      .innerJoin(holds, eq(holds.id, bookings.holdId))
      .where(eq(bookings.id, bookingId))
      .for('update', { of: bookings });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.cancelledAt !== null) return false;

    if (booking.seatIds.length > 0) {
      await tx
        .update(eventSeats)
        .set({ status: 'available', bookingId: null })
        .where(and(eq(eventSeats.eventId, booking.eventId), inArray(eventSeats.seatId, booking.seatIds), eq(eventSeats.bookingId, bookingId)));
    }
    for (const item of await gaItemsOf(tx, [booking.holdId])) {
      await tx.update(gaBuckets).set({ sold: sql`${gaBuckets.sold} - ${item.quantity}` }).where(eq(gaBuckets.id, item.bucketId));
    }
    const cancelledAt = this.clock.now();
    await tx.update(bookings).set({ cancelledAt }).where(eq(bookings.id, bookingId));
    await cancelTickets(tx, bookingId, cancelledAt);
    await recordEvent(tx, { orgId: booking.orgId, type: 'booking.cancelled', bookingId });
    return true;
  }

  private async confirmInTransaction(tx: Tx, orgId: string, holdId: string, actor: AuditActor, checkoutId: string | null) {
    const hold = await lockHold(tx, holdId, null);
    const now = this.clock.now(); // read after the lock, which may have been waited for
    assertConfirmable(hold, now);
    assertNoOpenPayment(hold, now, checkoutId);

    const booking = oneRow(
      await tx
        .insert(bookings)
        .values({ orgId, eventId: hold.eventId, holdId, totalMinor: hold.totalMinor, currency: hold.currency, createdAt: now })
        .returning({ id: bookings.id, createdAt: bookings.createdAt }),
    );
    // Writing the booking has locked its event: a stop or a cancellation is seen here, or waits for this and then finds this buyer among those with tickets
    const { stopped, cancelled } = await haltOf(tx, hold.eventId);
    assertNotCancelled(cancelled);
    if (checkoutId === null) assertNotStopped(stopped);
    // Whoever has paid gets what they paid for. The money waits here, and they hear what the others have heard
    else if (stopped && hold.buyerId !== null) await queueMail(tx, now, { kind: 'holder.stopped', orgId, eventId: hold.eventId, userId: hold.buyerId });
    const soldSeats = await tx
      .update(eventSeats)
      .set({ status: 'sold', bookingId: booking.id, holdId: null, holdExpiresAt: null })
      .where(seatsStillHeldBy(hold.eventId, [{ id: holdId, seatIds: hold.seatIds }]))
      .returning({ seatId: eventSeats.seatId, sectionId: eventSeats.sectionId, ticketTypeId: eventSeats.ticketTypeId });
    // An API instance whose clock runs ahead may already have given an expired seat of this hold to a new buyer.
    if (soldSeats.length !== hold.seatIds.length) throw new ConflictError('hold.expired', 'Time ran out, and these tickets went back on sale.');

    const gaItems = await gaItemsOf(tx, [holdId]);
    for (const item of gaItems) {
      await tx
        .update(gaBuckets)
        .set({ held: sql`${gaBuckets.held} - ${item.quantity}`, sold: sql`${gaBuckets.sold} + ${item.quantity}` })
        .where(eq(gaBuckets.id, item.bucketId));
    }
    await tx.update(holds).set({ status: 'confirmed' }).where(eq(holds.id, holdId));
    await issueTickets(tx, {
      orgId,
      eventId: hold.eventId,
      bookingId: booking.id,
      ownerId: hold.buyerId,
      soldAt: now,
      seats: soldSeats,
      generalAdmission: gaItems,
    });
    await recordEvent(tx, { orgId, type: 'booking.confirmed', bookingId: booking.id });

    await this.audit.record(tx, orgId, {
      actor,
      action: 'booking.created',
      target: { type: 'booking', id: booking.id },
      metadata: { holdId, totalMinor: hold.totalMinor, currency: hold.currency },
    });
    // Should the transaction fail after all, the buyer has only lost their turn
    if (hold.buyerId !== null && hold.admittedAt !== null) this.admissions.finish(hold.eventId, hold.buyerId, hold.admittedAt);
    return {
      id: booking.id,
      holdId,
      eventId: hold.eventId,
      totalMinor: hold.totalMinor,
      currency: hold.currency,
      createdAt: booking.createdAt,
      seatIds: soldSeats.map((seat) => seat.seatId).toSorted(),
      generalAdmission: quantitiesBySection(gaItems),
    };
  }
}
