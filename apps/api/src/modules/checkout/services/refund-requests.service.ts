import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import {
  AUDIT_ACTION,
  AUDIT_TARGET_TYPE,
  CHECKOUT_ERROR,
  CHECKOUT_STATUS,
  PERMISSION,
  REFUND_REASON,
  REFUND_STATUS,
} from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import { CLOCK } from '@/common/clock/clock.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { checkouts, refunds } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import type { AuditActor } from '@/common/types/audit.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { RefundsService } from '@/modules/checkout/services/refunds.service.js';
import type {
  OrderToCancel,
  RefundOrder,
  RefundRequestedBy,
} from '@/modules/checkout/types/services.js';
import { BookingsService } from '@/modules/inventory/services/bookings.service.js';

/**
 * Somebody asks for an order to be taken back, or for a refused refund to be tried again. Each request is written down
 * in one transaction, and only after that `RefundsService` sends the money.
 */
@Injectable()
export class RefundRequestsService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly refundsService: RefundsService,
    private readonly bookingsService: BookingsService,
    private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Cancels a sold booking, puts its seats back on sale and refunds it in full. Asking again changes nothing. */
  async refundBooking(principal: Principal, checkoutId: string): Promise<void> {
    assertCan(principal, PERMISSION.ORDER_REFUND);
    const { orgId } = principal;
    const refund = await this.tenantDb.withTenant(orgId, (tx) =>
      this.requestRefund(tx, orgId, checkoutId, {
        actor: auditActorFor(principal),
        action: AUDIT_ACTION.BOOKING_REFUNDED,
      }),
    );
    if (refund) {
      await this.refundsService.start(refund);
    }
  }

  /**
   * Takes one order back, once, inside the caller's transaction. What was not paid through Kataar has no money here to
   * send, so it only frees its places. Returns the refund to start once that transaction has committed, if there is one.
   */
  async cancelOrder(
    tx: Tx,
    orgId: string,
    { bookingId, checkoutId }: OrderToCancel,
    by: RefundRequestedBy,
  ): Promise<RefundOrder | null> {
    if (checkoutId !== null) {
      return this.requestRefund(tx, orgId, checkoutId, by);
    }
    const wasCancelledNow = await this.bookingsService.cancelBooking(tx, bookingId);
    if (wasCancelledNow) {
      await this.audit.record(tx, orgId, {
        actor: by.actor,
        action: by.action,
        target: { type: AUDIT_TARGET_TYPE.BOOKING, id: bookingId },
      });
    }
    return null;
  }

  /** Returns the refund to start, or null when its money has already arrived. */
  private async requestRefund(
    tx: Tx,
    orgId: string,
    checkoutId: string,
    { reason = REFUND_REASON.ORGANIZER_REQUEST, actor, action }: RefundRequestedBy,
  ): Promise<RefundOrder | null> {
    const { status, bookingId, provider, providerPaymentId, amountMinor, currency } =
      await lockCheckout(tx, checkoutId);
    if (providerPaymentId === null) {
      throw notPaidError();
    }
    const refund: RefundOrder = {
      orgId,
      checkoutId,
      provider,
      providerPaymentId,
      amountMinor,
      currency,
      reason,
    };
    switch (status) {
      case CHECKOUT_STATUS.COMPLETED:
        await this.refundsService.recordRefund(tx, refund);
        await this.audit.record(tx, orgId, {
          actor,
          action,
          target: { type: AUDIT_TARGET_TYPE.BOOKING, id: bookingId ?? checkoutId },
          metadata: { checkoutId, amountMinor, currency },
        });
        return refund;
      case CHECKOUT_STATUS.REFUNDING:
        // Already recorded. Starting its workflow again is a no-op, or resumes one that never started.
        return refund;
      case CHECKOUT_STATUS.REFUNDED:
        return null;
      case CHECKOUT_STATUS.OPENING:
      case CHECKOUT_STATUS.AWAITING_PAYMENT:
      case CHECKOUT_STATUS.FAILED:
        throw notPaidError();
    }
  }

  /**
   * Sends a refund that the provider refused once more, and returns its checkout. One that is on its way or has arrived
   * stays as it is, so asking twice sends it once.
   */
  async retry(principal: Principal, refundId: string): Promise<string> {
    assertCan(principal, PERMISSION.ORDER_REFUND);
    const { order, isPending } = await this.prepareRetry(
      principal.orgId,
      refundId,
      auditActorFor(principal),
    );
    if (isPending) {
      await this.refundsService.start(order);
    }
    return order.checkoutId;
  }

  /**
   * Writes the next attempt down, if the last one was refused. The caller starts the refund when it `isPending`, also if
   * it was before: whoever asked first may have crashed in between.
   */
  async prepareRetry(
    orgId: string,
    refundId: string,
    actor: AuditActor,
  ): Promise<{ order: RefundOrder; isPending: boolean }> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const { status, ...refund } = await lockRefund(tx, refundId);
      if (status !== REFUND_STATUS.FAILED) {
        return { order: { orgId, ...refund }, isPending: status === REFUND_STATUS.PENDING };
      }

      const attempt = refund.attempt + 1;
      await tx
        .update(refunds)
        .set({
          status: REFUND_STATUS.PENDING,
          attempt,
          providerRefundId: null,
          updatedAt: this.clock.now(),
        })
        .where(eq(refunds.id, refundId));
      const { checkoutId, amountMinor, currency } = refund;
      await this.audit.record(tx, orgId, {
        actor,
        action: AUDIT_ACTION.REFUND_RETRIED,
        target: { type: AUDIT_TARGET_TYPE.REFUND, id: refundId },
        metadata: { checkoutId, attempt, amountMinor, currency },
      });
      return { order: { orgId, ...refund, attempt }, isPending: true };
    });
  }
}

const lockCheckout = async (tx: Tx, checkoutId: string) =>
  firstOrNotFound(
    await tx
      .select({
        status: checkouts.status,
        provider: checkouts.provider,
        providerPaymentId: checkouts.providerPaymentId,
        amountMinor: checkouts.amountMinor,
        currency: checkouts.currency,
        bookingId: checkouts.bookingId,
      })
      .from(checkouts)
      .where(eq(checkouts.id, checkoutId))
      .for('update'),
    'Checkout',
  );

const lockRefund = async (tx: Tx, refundId: string) =>
  firstOrNotFound(
    await tx
      .select({
        status: refunds.status,
        checkoutId: refunds.checkoutId,
        provider: checkouts.provider,
        providerPaymentId: refunds.providerPaymentId,
        amountMinor: refunds.amountMinor,
        currency: refunds.currency,
        reason: refunds.reason,
        attempt: refunds.attempt,
      })
      .from(refunds)
      .innerJoin(checkouts, eq(checkouts.id, refunds.checkoutId))
      .where(eq(refunds.id, refundId))
      .for('update', { of: refunds }),
    'Refund',
  );

const notPaidError = () =>
  new ConflictError(
    CHECKOUT_ERROR.NOT_REFUNDABLE,
    'This order has not been paid, so there is nothing to refund.',
  );
