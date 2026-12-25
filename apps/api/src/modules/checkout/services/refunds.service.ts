import { DBOS } from '@dbos-inc/dbos-sdk';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import {
  AUDIT_ACTION,
  AUDIT_TARGET_TYPE,
  CHECKOUT_ERROR,
  CHECKOUT_STATUS,
  type CheckoutStatus,
  type PaymentProviderName,
  PERMISSION,
  REFUND_REASON,
  REFUND_STATUS,
  type RefundReason,
} from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import type { AuditActor, AuditEventInput } from '@/common/audit/audit.types.js';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { JOURNAL_ENTRY_KIND } from '@/common/constants/ledger.js';
import { oneRow, type Tx } from '@/common/db/db.js';
import { bookings, checkouts, paymentRoutes, refunds } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import type { Principal } from '@/common/types/principal.js';
import { untilDone } from '@/common/workflows/until-done.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { REFUND_CHANGE } from '@/modules/checkout/constants/checkout.js';
import {
  type RefundAttempt,
  refundChange,
  refundRef,
} from '@/modules/checkout/domain/refund-attempts.js';
import { BookingsService } from '@/modules/inventory/services/bookings.service.js';
import {
  bookingFeeReversalPostings,
  paymentToRefundPostings,
  refundPaidPostings,
  refundReturnedPostings,
  saleReversalPostings,
} from '@/modules/ledger/domain/postings.js';
import { postEntry } from '@/modules/ledger/services/ledger.js';
import { PaymentProviderError } from '@/modules/payments/providers/payment-provider.js';
import { PaymentProviders } from '@/modules/payments/services/payment-providers.js';

export interface RefundOrder {
  orgId: string;
  checkoutId: string;
  provider: PaymentProviderName;
  providerPaymentId: string;
  amountMinor: number;
  currency: string;
  reason: RefundReason;
  /** Which time it is sent to the provider. Optional, because workflows saved before retries existed do not have it. */
  attempt?: number;
}

export interface PaidOrder {
  bookingId: string;
  /** Null: free, or paid to the organizer. */
  checkoutId: string | null;
}

/** Who takes an order back, and what that is called in the activity. */
type By = Pick<AuditEventInput, 'actor' | 'action'> & { reason?: RefundReason };

const workflowIdOf = ({ provider, providerPaymentId, attempt = 1 }: RefundOrder) =>
  `refund:${provider}:${refundRef(providerPaymentId, attempt)}`;

/** What the provider said to a refund request. A refusal is an answer, not an error: only a person tries again. */
type ProviderAnswer =
  | {
      outcome: typeof REFUND_STATUS.SUCCEEDED | typeof REFUND_STATUS.PENDING;
      providerRefundId: string;
    }
  | { outcome: typeof REFUND_STATUS.FAILED; providerRefundId: null };

/**
 * Returns one payment to its buyer, as a durable workflow: it survives a crash or restart at any point and carries on
 * from its last finished step. Its id comes from the payment and the attempt, so asking for the same one again starts nothing new.
 */
@Injectable()
export class RefundsService {
  private readonly workflow: (order: RefundOrder) => Promise<void>;

  constructor(
    private readonly tenantDb: TenantDb,
    private readonly providers: PaymentProviders,
    private readonly bookingsService: BookingsService,
    private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {
    this.workflow = DBOS.registerWorkflow((order: RefundOrder) => this.refund(order), {
      name: 'refund',
    });
  }

  /**
   * Refunds a sold booking in full: the booking is cancelled and its seats go back on sale now, and the money goes back
   * to the buyer through the provider (a durable workflow). Asking again changes nothing.
   */
  async refundBooking(principal: Principal, checkoutId: string): Promise<void> {
    assertCan(principal, PERMISSION.ORDER_REFUND);
    const { orgId } = principal;
    const refundOrder = await this.tenantDb.withTenant(orgId, (tx) =>
      this.giveBack(tx, orgId, checkoutId, {
        actor: auditActorFor(principal),
        action: AUDIT_ACTION.BOOKING_REFUNDED,
      }),
    );
    if (refundOrder) {
      await this.start(refundOrder);
    }
  }

  /**
   * Takes one order back, once, inside the caller's transaction. What was not paid through Kataar has no money here to send, so it only frees
   * its places. Answers the refund to start after that, if there is one.
   */
  async takeBack(
    tx: Tx,
    orgId: string,
    { bookingId, checkoutId }: PaidOrder,
    by: By,
  ): Promise<RefundOrder | null> {
    if (checkoutId !== null) {
      return this.giveBack(tx, orgId, checkoutId, by);
    }
    const { actor, action } = by;
    if (await this.bookingsService.cancelBooking(tx, bookingId)) {
      await this.audit.record(tx, orgId, {
        actor,
        action,
        target: { type: AUDIT_TARGET_TYPE.BOOKING, id: bookingId },
      });
    }
    return null;
  }

  /** The part of a refund that is written down, once. Null when the money has arrived already. */
  private async giveBack(
    tx: Tx,
    orgId: string,
    checkoutId: string,
    { reason = REFUND_REASON.ORGANIZER_REQUEST, ...by }: By,
  ): Promise<RefundOrder | null> {
    const [checkout] = await tx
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
      .for('update');
    if (!checkout) {
      throw new NotFoundException('Checkout not found');
    }
    if (checkout.providerPaymentId === null) {
      throw new ConflictError(
        CHECKOUT_ERROR.NOT_REFUNDABLE,
        'This order has not been paid, so there is nothing to refund.',
      );
    }
    const order: RefundOrder = {
      orgId,
      checkoutId,
      provider: checkout.provider,
      providerPaymentId: checkout.providerPaymentId,
      amountMinor: checkout.amountMinor,
      currency: checkout.currency,
      reason,
    };
    switch (checkout.status) {
      case CHECKOUT_STATUS.COMPLETED:
        await this.record(tx, order);
        await this.audit.record(tx, orgId, {
          ...by,
          target: { type: AUDIT_TARGET_TYPE.BOOKING, id: checkout.bookingId ?? checkoutId },
          metadata: { checkoutId, amountMinor: checkout.amountMinor, currency: checkout.currency },
        });
        return order;
      case CHECKOUT_STATUS.REFUNDING:
        // Already recorded. Starting its workflow again is a no-op, or resumes one that never started.
        return order;
      case CHECKOUT_STATUS.REFUNDED:
        return null;
      case CHECKOUT_STATUS.OPENING:
      case CHECKOUT_STATUS.AWAITING_PAYMENT:
      case CHECKOUT_STATUS.FAILED:
        throw new ConflictError(
          CHECKOUT_ERROR.NOT_REFUNDABLE,
          'This order has not been paid, so there is nothing to refund.',
        );
    }
  }

  /**
   * Sends a refund the provider refused once more, and returns its checkout. One that is on its way or has arrived stays
   * as it is, so asking twice sends it once.
   */
  async retry(principal: Principal, refundId: string): Promise<string> {
    assertCan(principal, PERMISSION.ORDER_REFUND);
    const { order, isPending } = await this.tryAgain(
      principal.orgId,
      refundId,
      auditActorFor(principal),
    );
    if (isPending) {
      await this.start(order);
    }
    return order.checkoutId;
  }

  /** The part of it that is written down. `isPending`: it has to be started, also when it was pending already, because whoever asked first may have crashed before that. */
  async tryAgain(
    orgId: string,
    refundId: string,
    actor: AuditActor,
  ): Promise<{ order: RefundOrder; isPending: boolean }> {
    const { status, ...refund } = await this.tenantDb.withTenant(orgId, async (tx) => {
      const [found] = await tx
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
        .for('update', { of: refunds });
      if (!found) {
        throw new NotFoundException('Refund not found');
      }
      if (found.status !== REFUND_STATUS.FAILED) {
        return found;
      }
      const attempt = found.attempt + 1;
      await tx
        .update(refunds)
        .set({
          status: REFUND_STATUS.PENDING,
          attempt,
          providerRefundId: null,
          updatedAt: this.clock.now(),
        })
        .where(eq(refunds.id, refundId));
      await this.audit.record(tx, orgId, {
        actor,
        action: AUDIT_ACTION.REFUND_RETRIED,
        target: { type: AUDIT_TARGET_TYPE.REFUND, id: refundId },
        metadata: {
          checkoutId: found.checkoutId,
          attempt,
          amountMinor: found.amountMinor,
          currency: found.currency,
        },
      });
      return { ...found, status: REFUND_STATUS.PENDING, attempt };
    });
    return { order: { orgId, ...refund }, isPending: status === REFUND_STATUS.PENDING };
  }

  /** Starts this attempt at a payment's refund, or does nothing if it has already started. */
  async start(order: RefundOrder): Promise<void> {
    await DBOS.startWorkflow(this.workflow, { workflowID: workflowIdOf(order) })(order);
  }

  /** Records the outcome the provider reported for a refund. Repeated or outdated reports change nothing. */
  settle(
    orgId: string,
    { refundId, attempt }: RefundAttempt,
    outcome: typeof REFUND_STATUS.SUCCEEDED | typeof REFUND_STATUS.FAILED,
    providerRefundId: string | null,
  ): Promise<void> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const [refund] = await tx
        .select({
          status: refunds.status,
          attempt: refunds.attempt,
          paidAttempt: refunds.paidAttempt,
          checkoutId: refunds.checkoutId,
          providerPaymentId: refunds.providerPaymentId,
          amountMinor: refunds.amountMinor,
          currency: refunds.currency,
        })
        .from(refunds)
        .where(eq(refunds.id, refundId))
        .for('update');
      const change = refund && refundChange(refund, { outcome, attempt });
      if (!refund || !change) {
        return;
      }

      const { amountMinor, currency } = refund;
      const entry = { orgId, referenceId: refundId, attempt, currency };
      const write = (paidAttempt = refund.paidAttempt) =>
        tx
          .update(refunds)
          .set({ status: outcome, paidAttempt, providerRefundId, updatedAt: this.clock.now() })
          .where(eq(refunds.id, refundId));
      switch (change) {
        case REFUND_CHANGE.PAID:
          // Counted before: an old report of an attempt whose money has since come back
          if (
            !(await postEntry(tx, {
              ...entry,
              kind: JOURNAL_ENTRY_KIND.REFUND,
              postings: refundPaidPostings(amountMinor),
            }))
          ) {
            return;
          }
          await write(attempt);
          return this.moveCheckout(tx, refund, CHECKOUT_STATUS.REFUNDING, CHECKOUT_STATUS.REFUNDED);
        case REFUND_CHANGE.RETURNED:
          await write();
          await postEntry(tx, {
            ...entry,
            kind: JOURNAL_ENTRY_KIND.REFUND_RETURNED,
            postings: refundReturnedPostings(amountMinor),
          });
          return this.moveCheckout(tx, refund, CHECKOUT_STATUS.REFUNDED, CHECKOUT_STATUS.REFUNDING);
        case REFUND_CHANGE.REFUSED:
          // ponytail: a refused refund stays owed in the ledger (refunds_payable) and shows on its order, where someone
          // can try it again; alert on it once there is alerting (Phase 6).
          await write();
          return;
      }
    });
  }

  /** Only the payment that closed the checkout moves it; a duplicate payment's refund leaves it as it is. */
  private async moveCheckout(
    tx: Tx,
    refund: { checkoutId: string; providerPaymentId: string },
    from: CheckoutStatus,
    to: CheckoutStatus,
  ): Promise<void> {
    await tx
      .update(checkouts)
      .set({ status: to, updatedAt: this.clock.now() })
      .where(
        and(
          eq(checkouts.id, refund.checkoutId),
          eq(checkouts.status, from),
          eq(checkouts.providerPaymentId, refund.providerPaymentId),
        ),
      );
  }

  /**
   * Writes the refund down and moves the money to "owed to the buyer", once per payment, inside the caller's
   * transaction. An organizer's refund also cancels the booking, putting its seats back on sale. Returns the refund id.
   */
  async record(tx: Tx, order: RefundOrder): Promise<string> {
    const { orgId, checkoutId, providerPaymentId } = order;
    const [created] = await tx
      .insert(refunds)
      .values({
        orgId,
        checkoutId,
        providerPaymentId,
        reason: order.reason,
        amountMinor: order.amountMinor,
        currency: order.currency,
      })
      .onConflictDoNothing({ target: [refunds.checkoutId, refunds.providerPaymentId] })
      .returning({ id: refunds.id });
    if (!created) {
      const existing = await tx
        .select({ id: refunds.id })
        .from(refunds)
        .where(
          and(eq(refunds.checkoutId, checkoutId), eq(refunds.providerPaymentId, providerPaymentId)),
        );
      return oneRow(existing).id;
    }

    // Refund webhooks name the payment, not the order: route them to this organization.
    await tx
      .insert(paymentRoutes)
      .values({ provider: order.provider, providerRef: providerPaymentId, orgId, checkoutId })
      .onConflictDoNothing();
    const entry = { orgId, referenceId: created.id, currency: order.currency };
    switch (order.reason) {
      case REFUND_REASON.LATE_PAYMENT:
        await postEntry(tx, {
          ...entry,
          kind: JOURNAL_ENTRY_KIND.PAYMENT_TO_REFUND,
          postings: paymentToRefundPostings(order.amountMinor),
        });
        await this.markRefunding(tx, checkoutId, providerPaymentId, [
          CHECKOUT_STATUS.OPENING,
          CHECKOUT_STATUS.AWAITING_PAYMENT,
          CHECKOUT_STATUS.FAILED,
        ]);
        break;
      case REFUND_REASON.DUPLICATE_PAYMENT:
        await postEntry(tx, {
          ...entry,
          kind: JOURNAL_ENTRY_KIND.PAYMENT_TO_REFUND,
          postings: paymentToRefundPostings(order.amountMinor),
        });
        break;
      case REFUND_REASON.ORGANIZER_REQUEST:
      case REFUND_REASON.BUYER_REQUEST: {
        const [sold] = await tx
          .select({
            feeBps: checkouts.feeBps,
            bookingId: bookings.id,
            totalMinor: bookings.totalMinor,
          })
          .from(checkouts)
          .innerJoin(bookings, eq(bookings.id, checkouts.bookingId))
          .where(eq(checkouts.id, checkoutId));
        if (!sold) {
          throw new Error(`Checkout ${checkoutId} has no booking to refund`);
        }
        await postEntry(tx, {
          ...entry,
          kind: JOURNAL_ENTRY_KIND.SALE_REVERSAL,
          postings: saleReversalPostings(sold.totalMinor, sold.feeBps),
        });
        const bookingFeeMinor = order.amountMinor - sold.totalMinor;
        if (bookingFeeMinor > 0) {
          await postEntry(tx, {
            ...entry,
            kind: JOURNAL_ENTRY_KIND.BOOKING_FEE_REVERSAL,
            postings: bookingFeeReversalPostings(bookingFeeMinor),
          });
        }
        await this.bookingsService.cancelBooking(tx, sold.bookingId);
        await this.markRefunding(tx, checkoutId, providerPaymentId, [CHECKOUT_STATUS.COMPLETED]);
        break;
      }
    }
    return created.id;
  }

  private async markRefunding(
    tx: Tx,
    checkoutId: string,
    providerPaymentId: string,
    from: CheckoutStatus[],
  ): Promise<void> {
    await tx
      .update(checkouts)
      .set({ status: CHECKOUT_STATUS.REFUNDING, providerPaymentId, updatedAt: this.clock.now() })
      .where(and(eq(checkouts.id, checkoutId), inArray(checkouts.status, from)));
  }

  /** A refund owed is never dropped: one that ended in an error would stay "on its way" for good. */
  private async refund(order: RefundOrder): Promise<void> {
    const refundId = await untilDone('record', () =>
      this.tenantDb.withTenant(order.orgId, (tx) => this.record(tx, order)),
    );
    const attempt = { refundId, attempt: order.attempt ?? 1 };
    const answer = await untilDone('send', () => this.send(order, attempt));
    await untilDone('apply', () => this.apply(order.orgId, attempt, answer));
  }

  /** Asks the provider to refund. Errors worth retrying are thrown, so the step retries them with backoff. */
  private async send(
    order: RefundOrder,
    { refundId, attempt }: RefundAttempt,
  ): Promise<ProviderAnswer> {
    const provider = this.providers.find(order.provider);
    if (!provider) {
      throw new Error(`Payments through ${order.provider} are not configured`);
    }
    try {
      const refund = await provider.refund({
        refundRef: refundRef(refundId, attempt),
        providerPaymentId: order.providerPaymentId,
        amountMinor: order.amountMinor,
      });
      return { outcome: refund.status, providerRefundId: refund.providerRefundId };
    } catch (error) {
      if (error instanceof PaymentProviderError && !error.retryable) {
        return { outcome: REFUND_STATUS.FAILED, providerRefundId: null };
      }
      throw error;
    }
  }

  private async apply(
    orgId: string,
    attempt: RefundAttempt,
    answer: ProviderAnswer,
  ): Promise<void> {
    switch (answer.outcome) {
      case REFUND_STATUS.SUCCEEDED:
      case REFUND_STATUS.FAILED:
        return this.settle(orgId, attempt, answer.outcome, answer.providerRefundId);
      case REFUND_STATUS.PENDING:
        // The provider reports the outcome later, by webhook.
        await this.tenantDb.withTenant(orgId, (tx) =>
          tx
            .update(refunds)
            .set({ providerRefundId: answer.providerRefundId, updatedAt: this.clock.now() })
            .where(and(eq(refunds.id, attempt.refundId), eq(refunds.attempt, attempt.attempt))),
        );
        return;
    }
  }
}
