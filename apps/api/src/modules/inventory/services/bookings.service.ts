import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import {
  AUDIT_ACTION,
  AUDIT_ACTOR_TYPE,
  AUDIT_TARGET_TYPE,
  HOLD_ERROR,
  HOLD_STATUS,
  PERMISSION,
  WEBHOOK_EVENT,
} from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import { CLOCK } from '@/common/clock/clock.js';
import { SEAT_STATUS } from '@/common/constants/inventory.js';
import { MAIL_KIND } from '@/common/constants/mails.js';
import { oneRow } from '@/common/db/db.js';
import { datesChangedSincePurchase } from '@/common/db/events-of-series.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { bookings, eventSeats, gaBuckets, holds } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ConflictError, DomainError } from '@/common/errors/domain-error.js';
import { recordEvent } from '@/common/events/record-event.js';
import { queueMail } from '@/common/mail/queue-mail.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Buyer, Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { HELD_TICKETS_BECOME } from '@/modules/inventory/constants/inventory.js';
import {
  assertNotPaidThroughKataar,
  boxOfficePayment,
} from '@/modules/inventory/domain/box-office.js';
import {
  assertConfirmable,
  assertNoOpenPayment,
  assertNotCancelledForBuyers,
  assertNotStoppedForBuyers,
} from '@/modules/inventory/domain/hold-lifecycle.js';
import { quantitiesBySection } from '@/modules/inventory/domain/hold-request.js';
import type { ConfirmHoldDto } from '@/modules/inventory/dto/confirm-hold.dto.js';
import { settleBatchHolds } from '@/modules/inventory/repositories/batch-buckets.js';
import {
  loadHeldPlaces,
  loadTicketPrices,
  seatsStillHeldBy,
} from '@/modules/inventory/repositories/held-inventory.js';
import { loadSalesState, lockHold } from '@/modules/inventory/repositories/holds.js';
import { Admissions } from '@/modules/inventory/services/admissions.js';
import type {
  BoxOfficeSale,
  ChangesSinceHold,
  Confirmation,
} from '@/modules/inventory/types/services.js';
import { cancelTickets, issueTickets } from '@/modules/tickets/services/issue-tickets.js';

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
    assertCan(principal, PERMISSION.SALE_OPERATE);
    const { orgId } = principal;
    const boxOffice: BoxOfficeSale = {
      paidBy: paidBy ?? null,
      buyerName: buyerName || null,
      buyerEmail: buyerEmail ?? null,
    };
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const earlierSale = await findEarlierSale(tx, holdId);
      if (earlierSale) {
        return earlierSale;
      }
      return this.confirmInTransaction(tx, {
        orgId,
        holdId,
        actor: auditActorFor(principal),
        checkoutId: null,
        boxOffice,
      });
    });
  }

  /**
   * Takes back an order whose money never came through Kataar, and puts its places on sale again. Its money is given back by hand. Whoever may
   * sell may correct a sale at the box office; what a buyer has in their own account is not taken away as easily.
   */
  cancelPaidOutside(principal: Principal, orderId: string): Promise<void> {
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const hold = await lockHold(tx, orderId, null);
      const isBoxOfficeSale = hold.buyerId === null;
      assertCan(principal, isBoxOfficeSale ? PERMISSION.SALE_OPERATE : PERMISSION.ORDER_REFUND);
      const { id, ...money } = firstOrNotFound(
        await tx
          .select({
            id: bookings.id,
            amountMinor: bookings.totalMinor,
            currency: bookings.currency,
            paidBy: bookings.paidBy,
          })
          .from(bookings)
          .where(eq(bookings.holdId, orderId)),
        'Order',
      );
      assertNotPaidThroughKataar(hold);
      // Asked twice, it is cancelled once
      if (!(await this.cancelBooking(tx, id))) {
        return;
      }
      // The money goes back by hand, and this is the only place that says who has to answer for it
      await this.audit.record(tx, principal.orgId, {
        actor: auditActorFor(principal),
        action: AUDIT_ACTION.BOOKING_TAKEN_BACK,
        target: { type: AUDIT_TARGET_TYPE.BOOKING, id },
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
          HOLD_ERROR.NOT_FREE,
          'These tickets have a price; pay for them through a checkout',
        );
      }
      return this.confirmInTransaction(tx, {
        orgId: buyer.orgId,
        holdId,
        actor: auditActorFor(buyer),
        checkoutId: null,
      });
    });
  }

  /** Confirms a hold its checkout has been paid for, inside the checkout's transaction (with its ledger entry). */
  confirmForCheckout(tx: Tx, orgId: string, holdId: string, checkoutId: string) {
    return this.confirmInTransaction(tx, {
      orgId,
      holdId,
      actor: { type: AUDIT_ACTOR_TYPE.SYSTEM },
      checkoutId,
    });
  }

  /** Cancels a sold booking and puts its seats and places back on sale, once. False if it was already cancelled. */
  async cancelBooking(tx: Tx, bookingId: string): Promise<boolean> {
    const booking = firstOrNotFound(
      await tx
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
        .for('update', { of: bookings }),
      'Booking',
    );
    if (booking.cancelledAt !== null) {
      return false;
    }

    await putSeatsBackOnSale(tx, bookingId, booking);
    // Not to its batch: whoever comes now would pay less than those who came in time
    for (const { bucketId, quantity } of await loadHeldPlaces(tx, [booking.holdId])) {
      await tx
        .update(gaBuckets)
        .set({ sold: sql`${gaBuckets.sold} - ${quantity}` })
        .where(eq(gaBuckets.id, bucketId));
    }
    const cancelledAt = this.clock.now();
    await tx.update(bookings).set({ cancelledAt }).where(eq(bookings.id, bookingId));
    await cancelTickets(tx, bookingId, cancelledAt);
    await recordEvent(tx, {
      orgId: booking.orgId,
      type: WEBHOOK_EVENT.BOOKING_CANCELLED,
      bookingId,
    });
    return true;
  }

  private async confirmInTransaction(tx: Tx, confirmation: Confirmation) {
    const { orgId, holdId, actor, checkoutId } = confirmation;
    const hold = await lockHold(tx, holdId, null);
    const now = this.clock.now(); // read after the lock, which may have been waited for
    assertConfirmable(hold, now);
    assertNoOpenPayment(hold, now, checkoutId);

    const booking = await insertBooking(tx, confirmation, hold, now);
    // Writing the booking has locked its event: a stop or a cancellation is seen here, or waits for this and then finds this buyer among those with tickets
    const sales = await loadSalesState(tx, hold.eventId, holdId);
    assertNotCancelledForBuyers(sales.cancelled);
    if (checkoutId === null) {
      assertNotStoppedForBuyers(sales.stopped);
    }
    if (hold.buyerId !== null) {
      const buyer = { orgId, userId: hold.buyerId };
      await queueMailsAboutChanges(tx, now, buyer, { eventId: hold.eventId, holdId, ...sales });
    }

    const { totalMinor, paidBy } = booking;
    const soldSeats = await sellSeats(tx, booking, hold.seatIds);
    await settleBatchHolds(tx, [holdId], HELD_TICKETS_BECOME.SOLD, now);
    const soldPlaces = await sellPlaces(tx, holdId);
    await tx
      .update(holds)
      .set({ status: HOLD_STATUS.CONFIRMED, totalMinor })
      .where(eq(holds.id, holdId));
    await issueTickets(tx, {
      orgId,
      eventId: hold.eventId,
      bookingId: booking.id,
      ownerId: hold.buyerId,
      soldAt: now,
      prices: await loadPricesPaid(tx, booking),
      seats: soldSeats,
      generalAdmission: soldPlaces,
    });
    await recordEvent(tx, { orgId, type: WEBHOOK_EVENT.BOOKING_CONFIRMED, bookingId: booking.id });
    await this.audit.record(tx, orgId, {
      actor,
      action: AUDIT_ACTION.BOOKING_CREATED,
      target: { type: AUDIT_TARGET_TYPE.BOOKING, id: booking.id },
      metadata: { holdId, totalMinor, currency: hold.currency, ...(paidBy !== null && { paidBy }) },
    });

    // Should the transaction fail after all, the buyer has only lost their turn
    if (hold.buyerId !== null && hold.admittedAt !== null) {
      this.admissions.endTurn(hold.eventId, hold.buyerId, hold.admittedAt);
    }
    return withPlaces(booking, hold.seatIds, soldPlaces);
  }
}

const bookingColumns = {
  id: bookings.id,
  holdId: bookings.holdId,
  eventId: bookings.eventId,
  totalMinor: bookings.totalMinor,
  currency: bookings.currency,
  paidBy: bookings.paidBy,
  createdAt: bookings.createdAt,
};
type Booking = Pick<typeof bookings.$inferSelect, keyof typeof bookingColumns>;

const withPlaces = (
  booking: Booking,
  seatIds: string[],
  places: { sectionId: string; quantity: number }[],
) => ({
  ...booking,
  seatIds: seatIds.toSorted(),
  generalAdmission: quantitiesBySection(places),
});

/** An order that still stands and was not paid through Kataar. Waits for whoever is selling the same hold. */
const findEarlierSale = async (tx: Tx, holdId: string) => {
  const { status, checkoutId, seatIds } = await lockHold(tx, holdId, null);
  if (status !== HOLD_STATUS.CONFIRMED || checkoutId !== null) {
    return null;
  }
  const [booking] = await tx
    .select(bookingColumns)
    .from(bookings)
    .where(and(eq(bookings.holdId, holdId), isNull(bookings.cancelledAt)));
  return booking ? withPlaces(booking, seatIds, await loadHeldPlaces(tx, [holdId])) : null;
};

const NO_BOX_OFFICE_DETAILS: BoxOfficeSale = { paidBy: null, buyerName: null, buyerEmail: null };

const insertBooking = async (
  tx: Tx,
  { orgId, holdId, boxOffice = NO_BOX_OFFICE_DETAILS }: Confirmation,
  hold: Awaited<ReturnType<typeof lockHold>>,
  now: Date,
): Promise<Booking> => {
  // An organizer can also confirm what a buyer holds in the store. That order is in their account, so nobody types who they are
  const { buyerName, buyerEmail } = hold.buyerId === null ? boxOffice : NO_BOX_OFFICE_DETAILS;
  return oneRow(
    await tx
      .insert(bookings)
      .values({
        orgId,
        eventId: hold.eventId,
        holdId,
        currency: hold.currency,
        createdAt: now,
        ...boxOfficePayment(hold.totalMinor, boxOffice.paidBy),
        buyerName,
        buyerEmail,
      })
      .returning(bookingColumns),
  );
};

/** What the buyers of an event have heard since this one chose their places. */
const queueMailsAboutChanges = async (
  tx: Tx,
  now: Date,
  buyer: { orgId: string; userId: string },
  { eventId, holdId, stopped, moveId, isPass }: ChangesSinceHold,
): Promise<void> => {
  // Whoever has paid gets what they paid for. The money waits here, and they hear what the others have heard
  if (stopped) {
    await queueMail(tx, now, { ...buyer, kind: MAIL_KIND.HOLDER_STOPPED, eventId });
  }
  // They chose their places when the event still had its old date
  if (moveId !== null) {
    await queueMail(tx, now, { ...buyer, kind: MAIL_KIND.HOLDER_MOVED, eventId, moveId });
  }
  if (!isPass) {
    return;
  }
  for (const date of await datesChangedSincePurchase(tx, eventId, holdId)) {
    const mail = date.cancelled
      ? { ...buyer, kind: MAIL_KIND.HOLDER_DATE_CANCELLED, eventId: date.eventId }
      : {
          ...buyer,
          kind: MAIL_KIND.HOLDER_MOVED,
          eventId: date.eventId,
          moveId: date.moveId ?? undefined,
        };
    await queueMail(tx, now, mail);
  }
};

const sellSeats = async (tx: Tx, { id, eventId, holdId }: Booking, seatIds: string[]) => {
  const soldSeats = await tx
    .update(eventSeats)
    .set({ status: SEAT_STATUS.SOLD, bookingId: id, holdId: null, holdExpiresAt: null })
    .where(seatsStillHeldBy(eventId, [{ id: holdId, seatIds }]))
    .returning({
      seatId: eventSeats.seatId,
      sectionId: eventSeats.sectionId,
      ticketTypeId: eventSeats.ticketTypeId,
    });
  // An API instance whose clock runs ahead may already have given an expired seat of this hold to a new buyer.
  if (soldSeats.length !== seatIds.length) {
    throw new ConflictError(
      HOLD_ERROR.EXPIRED,
      'Time ran out, and these tickets went back on sale.',
    );
  }
  return soldSeats;
};

const sellPlaces = async (tx: Tx, holdId: string) => {
  const places = await loadHeldPlaces(tx, [holdId]);
  for (const { bucketId, quantity } of places) {
    await tx
      .update(gaBuckets)
      .set({
        held: sql`${gaBuckets.held} - ${quantity}`,
        sold: sql`${gaBuckets.sold} + ${quantity}`,
      })
      .where(eq(gaBuckets.id, bucketId));
  }
  return places;
};

/** What was paid stands on a ticket, and nothing was for those that are given away. */
const loadPricesPaid = async (
  tx: Tx,
  { eventId, holdId, totalMinor }: Booking,
): Promise<Map<string, number>> => {
  const prices = await loadTicketPrices(tx, eventId, holdId);
  return totalMinor === 0 ? new Map([...prices.keys()].map((typeId) => [typeId, 0])) : prices;
};

const putSeatsBackOnSale = async (
  tx: Tx,
  bookingId: string,
  { eventId, seatIds }: { eventId: string; seatIds: string[] },
): Promise<void> => {
  if (seatIds.length === 0) {
    return;
  }
  await tx
    .update(eventSeats)
    .set({ status: SEAT_STATUS.AVAILABLE, bookingId: null })
    .where(
      and(
        eq(eventSeats.eventId, eventId),
        inArray(eventSeats.seatId, seatIds),
        eq(eventSeats.bookingId, bookingId),
      ),
    );
};
