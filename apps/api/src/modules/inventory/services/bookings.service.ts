import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import type { AuditActor } from '@/common/audit/audit.types.js';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { oneRow, type Tx } from '@/common/db/db.js';
import { bookings, eventSeats, gaBuckets, holds } from '@/common/db/schema/index.js';
import { changedSince } from '@/common/db/series-beside.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ConflictError, DomainError } from '@/common/errors/domain-error.js';
import { recordEvent } from '@/common/events/record-event.js';
import { queueMail } from '@/common/mail/queue-mail.js';
import type { Buyer, Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { cancelTickets, issueTickets } from '@/modules/tickets/services/issue-tickets.js';
import { assertNotPaidThroughKataar, takenFor } from '@/modules/inventory/domain/box-office.js';
import {
  assertConfirmable,
  assertNoOpenPayment,
  assertNotCancelled,
  assertNotStopped,
} from '@/modules/inventory/domain/hold-lifecycle.js';
import { quantitiesBySection } from '@/modules/inventory/domain/hold-request.js';
import type { ConfirmHoldDto } from '@/modules/inventory/dto/confirm-hold.dto.js';
import { endBatchHolds } from '@/modules/inventory/repositories/batch-buckets.js';
import {
  gaItemsOf,
  pricesOf,
  seatsStillHeldBy,
} from '@/modules/inventory/repositories/held-inventory.js';
import { haltOf, lockHold } from '@/modules/inventory/repositories/holds.js';
import { Admissions } from '@/modules/inventory/services/admissions.js';

/** What somebody at the box office said about the buyer. */
type Door = Required<Pick<typeof bookings.$inferSelect, 'paidBy' | 'buyerName' | 'buyerEmail'>>;
const NOBODY_SAID: Door = { paidBy: null, buyerName: null, buyerEmail: null };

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
   * Asked again, because the first answer was lost, it answers the order as it was made. Nobody is sold to twice, and the till says cash
   * when it was cash, whatever is said now.
   */
  confirm(
    principal: Principal,
    holdId: string,
    { paidBy, buyerName, buyerEmail }: ConfirmHoldDto = {},
  ) {
    assertCan(principal, 'sale.operate');
    const door = {
      paidBy: paidBy ?? null,
      buyerName: buyerName || null,
      buyerEmail: buyerEmail ?? null,
    };
    return this.tenantDb.withTenant(
      principal.orgId,
      async (tx) =>
        (await soldBefore(tx, holdId)) ??
        this.confirmInTransaction(
          tx,
          principal.orgId,
          holdId,
          auditActorFor(principal),
          null,
          door,
        ),
    );
  }

  /**
   * Takes back an order whose money never came through Kataar, and puts its places on sale again. Its money is given back by hand. Whoever may
   * sell may correct a sale at the box office; what a buyer has in their own account is not taken away as easily.
   */
  cancelOutside(principal: Principal, orderId: string): Promise<void> {
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const hold = await lockHold(tx, orderId, null);
      assertCan(principal, hold.buyerId === null ? 'sale.operate' : 'order.refund');
      const [booking] = await tx
        .select({
          id: bookings.id,
          amountMinor: bookings.totalMinor,
          currency: bookings.currency,
          paidBy: bookings.paidBy,
        })
        .from(bookings)
        .where(eq(bookings.holdId, orderId));
      if (!booking) {
        throw new NotFoundException('Order not found');
      }
      assertNotPaidThroughKataar(hold);
      // Asked twice, it is cancelled once
      if (!(await this.cancelBooking(tx, booking.id))) {
        return;
      }
      const { id, ...money } = booking;
      // The money goes back by hand, and this is the only place that says who has to answer for it
      await this.audit.record(tx, principal.orgId, {
        actor: auditActorFor(principal),
        action: 'booking.taken_back',
        target: { type: 'booking', id },
        metadata: money,
      });
    });
  }

  /** Confirms a buyer's hold on free tickets, which has nothing to check out. */
  claimFree(buyer: Buyer, holdId: string) {
    return this.tenantDb.withTenant(buyer.orgId, async (tx) => {
      const hold = await lockHold(tx, holdId, buyer.userId);
      if (hold.totalMinor > 0) {
        throw new DomainError(
          'hold.not_free',
          'These tickets have a price; pay for them through a checkout',
        );
      }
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
      .select({
        orgId: bookings.orgId,
        eventId: bookings.eventId,
        holdId: bookings.holdId,
        cancelledAt: bookings.cancelledAt,
        seatIds: holds.seatIds,
      })
      .from(bookings)
      .innerJoin(holds, eq(holds.id, bookings.holdId))
      .where(eq(bookings.id, bookingId))
      .for('update', { of: bookings });
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }
    if (booking.cancelledAt !== null) {
      return false;
    }

    if (booking.seatIds.length > 0) {
      await tx
        .update(eventSeats)
        .set({ status: 'available', bookingId: null })
        .where(
          and(
            eq(eventSeats.eventId, booking.eventId),
            inArray(eventSeats.seatId, booking.seatIds),
            eq(eventSeats.bookingId, bookingId),
          ),
        );
    }
    // Not to its batch: whoever comes now would pay less than those who came in time
    for (const item of await gaItemsOf(tx, [booking.holdId])) {
      await tx
        .update(gaBuckets)
        .set({ sold: sql`${gaBuckets.sold} - ${item.quantity}` })
        .where(eq(gaBuckets.id, item.bucketId));
    }
    const cancelledAt = this.clock.now();
    await tx.update(bookings).set({ cancelledAt }).where(eq(bookings.id, bookingId));
    await cancelTickets(tx, bookingId, cancelledAt);
    await recordEvent(tx, { orgId: booking.orgId, type: 'booking.cancelled', bookingId });
    return true;
  }

  private async confirmInTransaction(
    tx: Tx,
    orgId: string,
    holdId: string,
    actor: AuditActor,
    checkoutId: string | null,
    door: Door = NOBODY_SAID,
  ) {
    const hold = await lockHold(tx, holdId, null);
    const now = this.clock.now(); // read after the lock, which may have been waited for
    assertConfirmable(hold, now);
    assertNoOpenPayment(hold, now, checkoutId);

    const { totalMinor, paidBy } = takenFor(hold.totalMinor, door.paidBy);
    // An organizer can also confirm what a buyer holds in the store. That order is in their account, so nobody types who they are
    const { buyerName, buyerEmail } = hold.buyerId === null ? door : NOBODY_SAID;
    const booking = oneRow(
      await tx
        .insert(bookings)
        .values({
          orgId,
          eventId: hold.eventId,
          holdId,
          totalMinor,
          currency: hold.currency,
          createdAt: now,
          paidBy,
          buyerName,
          buyerEmail,
        })
        .returning(soldColumns),
    );
    // Writing the booking has locked its event: a stop or a cancellation is seen here, or waits for this and then finds this buyer among those with tickets
    const { stopped, cancelled, moveId, isPass } = await haltOf(tx, hold.eventId, holdId);
    assertNotCancelled(cancelled);
    if (checkoutId === null) {
      assertNotStopped(stopped);
    }
    // Whoever has paid gets what they paid for. The money waits here, and they hear what the others have heard
    else if (stopped && hold.buyerId !== null) {
      await queueMail(tx, now, {
        kind: 'holder.stopped',
        orgId,
        eventId: hold.eventId,
        userId: hold.buyerId,
      });
    }
    // They chose their places when the event still had its old date
    if (moveId !== null && hold.buyerId !== null) {
      await queueMail(tx, now, {
        kind: 'holder.moved',
        orgId,
        eventId: hold.eventId,
        userId: hold.buyerId,
        moveId,
      });
    }
    if (isPass && hold.buyerId !== null) {
      const to = { orgId, userId: hold.buyerId };
      for (const { eventId, cancelled: isOff, moveId: lastMove } of await changedSince(
        tx,
        hold.eventId,
        holdId,
      )) {
        await queueMail(
          tx,
          now,
          isOff
            ? { ...to, kind: 'holder.date_cancelled', eventId }
            : { ...to, kind: 'holder.moved', eventId, moveId: lastMove ?? undefined },
        );
      }
    }
    const soldSeats = await tx
      .update(eventSeats)
      .set({ status: 'sold', bookingId: booking.id, holdId: null, holdExpiresAt: null })
      .where(seatsStillHeldBy(hold.eventId, [{ id: holdId, seatIds: hold.seatIds }]))
      .returning({
        seatId: eventSeats.seatId,
        sectionId: eventSeats.sectionId,
        ticketTypeId: eventSeats.ticketTypeId,
      });
    // An API instance whose clock runs ahead may already have given an expired seat of this hold to a new buyer.
    if (soldSeats.length !== hold.seatIds.length) {
      throw new ConflictError('hold.expired', 'Time ran out, and these tickets went back on sale.');
    }

    await endBatchHolds(tx, [holdId], 'sold', now);
    const gaItems = await gaItemsOf(tx, [holdId]);
    for (const item of gaItems) {
      await tx
        .update(gaBuckets)
        .set({
          held: sql`${gaBuckets.held} - ${item.quantity}`,
          sold: sql`${gaBuckets.sold} + ${item.quantity}`,
        })
        .where(eq(gaBuckets.id, item.bucketId));
    }
    await tx.update(holds).set({ status: 'confirmed', totalMinor }).where(eq(holds.id, holdId));
    const cost = await pricesOf(tx, hold.eventId, holdId);
    // What was paid stands on a ticket, and nothing was for those that are given away
    const prices = totalMinor === 0 ? new Map([...cost.keys()].map((typeId) => [typeId, 0])) : cost;
    await issueTickets(tx, {
      orgId,
      eventId: hold.eventId,
      bookingId: booking.id,
      ownerId: hold.buyerId,
      soldAt: now,
      prices,
      seats: soldSeats,
      generalAdmission: gaItems,
    });
    await recordEvent(tx, { orgId, type: 'booking.confirmed', bookingId: booking.id });

    await this.audit.record(tx, orgId, {
      actor,
      action: 'booking.created',
      target: { type: 'booking', id: booking.id },
      metadata: { holdId, totalMinor, currency: hold.currency, ...(paidBy !== null && { paidBy }) },
    });
    // Should the transaction fail after all, the buyer has only lost their turn
    if (hold.buyerId !== null && hold.admittedAt !== null) {
      this.admissions.finish(hold.eventId, hold.buyerId, hold.admittedAt);
    }
    return {
      ...booking,
      seatIds: hold.seatIds.toSorted(),
      generalAdmission: quantitiesBySection(gaItems),
    };
  }
}

const soldColumns = {
  id: bookings.id,
  holdId: bookings.holdId,
  eventId: bookings.eventId,
  totalMinor: bookings.totalMinor,
  currency: bookings.currency,
  paidBy: bookings.paidBy,
  createdAt: bookings.createdAt,
};

/** An order that still stands and was not paid through Kataar. Waits for whoever is selling the same hold. */
const soldBefore = async (tx: Tx, holdId: string) => {
  const { status, checkoutId, seatIds } = await lockHold(tx, holdId, null);
  if (status !== 'confirmed' || checkoutId !== null) {
    return null;
  }
  const [booking] = await tx
    .select(soldColumns)
    .from(bookings)
    .where(and(eq(bookings.holdId, holdId), isNull(bookings.cancelledAt)));
  return booking
    ? {
        ...booking,
        seatIds: seatIds.toSorted(),
        generalAdmission: quantitiesBySection(await gaItemsOf(tx, [holdId])),
      }
    : null;
};
