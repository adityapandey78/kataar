import { DBOS } from '@dbos-inc/dbos-sdk';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { CHECKOUT_STATUS, type CheckoutStatus, REFUND_REASON, REFUND_STATUS } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { JOURNAL_ENTRY_KIND } from '@/common/constants/ledger.js';
import { oneRow } from '@/common/db/db.js';
import { bookings, checkouts, paymentRoutes, refunds } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import { untilDone } from '@/common/workflows/until-done.js';
import { REFUND_CHANGE } from '@/modules/checkout/constants/checkout.js';
import { decideRefundChange, toRefundRef } from '@/modules/checkout/domain/refund-attempts.js';
import type { RefundAttempt } from '@/modules/checkout/types/domain.js';
import type { ProviderAnswer, RefundOrder } from '@/modules/checkout/types/services.js';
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
    @Inject(CLOCK) private readonly clock: Clock,
  ) {
    this.workflow = DBOS.registerWorkflow((order: RefundOrder) => this.runRefund(order), {
      name: 'refund',
    });
  }

  /** Starts this attempt at a payment's refund, or does nothing if it has already started. */
  async start(order: RefundOrder): Promise<void> {
    await DBOS.startWorkflow(this.workflow, { workflowID: toWorkflowId(order) })(order);
  }

  /** A refund owed is never dropped: one that ended in an error would stay "on its way" for good. */
  private async runRefund(order: RefundOrder): Promise<void> {
    const refundId = await untilDone('record', () =>
      this.tenantDb.withTenant(order.orgId, (tx) => this.recordRefund(tx, order)),
    );
    const attempt = { refundId, attempt: order.attempt ?? 1 };
    const answer = await untilDone('send', () => this.sendToProvider(order, attempt));
    await untilDone('apply', () => this.applyAnswer(order.orgId, attempt, answer));
  }

  /**
   * Writes the refund down and moves the money to "owed to the buyer", once per payment, inside the caller's
   * transaction. A refund somebody asked for also cancels the booking, putting its seats back on sale. Returns the
   * refund's id.
   */
  async recordRefund(tx: Tx, order: RefundOrder): Promise<string> {
    const refundId = await insertRefund(tx, order);
    if (refundId === null) {
      return findRefundId(tx, order);
    }

    await routeRefundWebhooks(tx, order);
    switch (order.reason) {
      case REFUND_REASON.LATE_PAYMENT:
        await oweUnusedPayment(tx, refundId, order);
        await this.markRefunding(tx, order, [
          CHECKOUT_STATUS.OPENING,
          CHECKOUT_STATUS.AWAITING_PAYMENT,
          CHECKOUT_STATUS.FAILED,
        ]);
        break;
      case REFUND_REASON.DUPLICATE_PAYMENT:
        await oweUnusedPayment(tx, refundId, order);
        break;
      case REFUND_REASON.ORGANIZER_REQUEST:
      case REFUND_REASON.BUYER_REQUEST:
        await this.reverseSale(tx, refundId, order);
        await this.markRefunding(tx, order, [CHECKOUT_STATUS.COMPLETED]);
        break;
    }
    return refundId;
  }

  /** The price and the booking fee are owed back to the buyer, and the booking is cancelled. */
  private async reverseSale(
    tx: Tx,
    refundId: string,
    { orgId, checkoutId, amountMinor, currency }: RefundOrder,
  ): Promise<void> {
    const [sale] = await tx
      .select({
        feeBps: checkouts.feeBps,
        bookingId: bookings.id,
        totalMinor: bookings.totalMinor,
      })
      .from(checkouts)
      .innerJoin(bookings, eq(bookings.id, checkouts.bookingId))
      .where(eq(checkouts.id, checkoutId));
    if (!sale) {
      throw new Error(`Checkout ${checkoutId} has no booking to refund`);
    }

    await postEntry(tx, {
      orgId,
      kind: JOURNAL_ENTRY_KIND.SALE_REVERSAL,
      referenceId: refundId,
      currency,
      postings: saleReversalPostings(sale.totalMinor, sale.feeBps),
    });
    const bookingFeeMinor = amountMinor - sale.totalMinor;
    if (bookingFeeMinor > 0) {
      await postEntry(tx, {
        orgId,
        kind: JOURNAL_ENTRY_KIND.BOOKING_FEE_REVERSAL,
        referenceId: refundId,
        currency,
        postings: bookingFeeReversalPostings(bookingFeeMinor),
      });
    }
    await this.bookingsService.cancelBooking(tx, sale.bookingId);
  }

  private async markRefunding(
    tx: Tx,
    { checkoutId, providerPaymentId }: RefundOrder,
    from: CheckoutStatus[],
  ): Promise<void> {
    await tx
      .update(checkouts)
      .set({ status: CHECKOUT_STATUS.REFUNDING, providerPaymentId, updatedAt: this.clock.now() })
      .where(and(eq(checkouts.id, checkoutId), inArray(checkouts.status, from)));
  }

  /** Asks the provider to refund. Errors worth retrying are thrown, so the step retries them with backoff. */
  private async sendToProvider(
    order: RefundOrder,
    { refundId, attempt }: RefundAttempt,
  ): Promise<ProviderAnswer> {
    const provider = this.providers.find(order.provider);
    if (!provider) {
      throw new Error(`Payments through ${order.provider} are not configured`);
    }
    try {
      const refund = await provider.refund({
        refundRef: toRefundRef(refundId, attempt),
        providerPaymentId: order.providerPaymentId,
        amountMinor: order.amountMinor,
      });
      return { outcome: refund.status, providerRefundId: refund.providerRefundId };
    } catch (error) {
      const isRefusal = error instanceof PaymentProviderError && !error.retryable;
      if (isRefusal) {
        return { outcome: REFUND_STATUS.FAILED, providerRefundId: null };
      }
      throw error;
    }
  }

  private async applyAnswer(
    orgId: string,
    attempt: RefundAttempt,
    { outcome, providerRefundId }: ProviderAnswer,
  ): Promise<void> {
    switch (outcome) {
      case REFUND_STATUS.SUCCEEDED:
      case REFUND_STATUS.FAILED:
        return this.applyOutcome(orgId, attempt, outcome, providerRefundId);
      case REFUND_STATUS.PENDING:
        // The provider reports the outcome later, by webhook.
        await this.tenantDb.withTenant(orgId, (tx) =>
          tx
            .update(refunds)
            .set({ providerRefundId, updatedAt: this.clock.now() })
            .where(and(eq(refunds.id, attempt.refundId), eq(refunds.attempt, attempt.attempt))),
        );
        return;
    }
  }

  /** Records the outcome the provider reported for a refund. Repeated or outdated reports change nothing. */
  applyOutcome(
    orgId: string,
    { refundId, attempt }: RefundAttempt,
    outcome: typeof REFUND_STATUS.SUCCEEDED | typeof REFUND_STATUS.FAILED,
    providerRefundId: string | null,
  ): Promise<void> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const refund = await lockRefund(tx, refundId);
      const change = refund && decideRefundChange(refund, { outcome, attempt });
      if (!refund || !change) {
        return;
      }

      const { amountMinor, currency } = refund;
      const entry = { orgId, referenceId: refundId, attempt, currency };
      const reported = { status: outcome, providerRefundId, updatedAt: this.clock.now() };
      switch (change) {
        case REFUND_CHANGE.PAID: {
          const isFirstReport = await postEntry(tx, {
            ...entry,
            kind: JOURNAL_ENTRY_KIND.REFUND,
            postings: refundPaidPostings(amountMinor),
          });
          // Counted before: an old report of an attempt whose money has since come back
          if (!isFirstReport) {
            return;
          }
          await updateRefund(tx, refundId, { ...reported, paidAttempt: attempt });
          return this.moveCheckout(tx, refund, CHECKOUT_STATUS.REFUNDING, CHECKOUT_STATUS.REFUNDED);
        }
        case REFUND_CHANGE.RETURNED:
          await updateRefund(tx, refundId, reported);
          await postEntry(tx, {
            ...entry,
            kind: JOURNAL_ENTRY_KIND.REFUND_RETURNED,
            postings: refundReturnedPostings(amountMinor),
          });
          return this.moveCheckout(tx, refund, CHECKOUT_STATUS.REFUNDED, CHECKOUT_STATUS.REFUNDING);
        case REFUND_CHANGE.REFUSED:
          // ponytail: a refused refund stays owed in the ledger (refunds_payable) and shows on its order, where someone
          // can try it again; alert on it once there is alerting (Phase 6).
          return updateRefund(tx, refundId, reported);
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
}

const toWorkflowId = ({ provider, providerPaymentId, attempt = 1 }: RefundOrder) =>
  `refund:${provider}:${toRefundRef(providerPaymentId, attempt)}`;

/** Null when this payment has a refund already. */
const insertRefund = async (tx: Tx, order: RefundOrder): Promise<string | null> => {
  const { orgId, checkoutId, providerPaymentId, reason, amountMinor, currency } = order;
  const [created] = await tx
    .insert(refunds)
    .values({ orgId, checkoutId, providerPaymentId, reason, amountMinor, currency })
    .onConflictDoNothing({ target: [refunds.checkoutId, refunds.providerPaymentId] })
    .returning({ id: refunds.id });
  return created?.id ?? null;
};

const findRefundId = async (
  tx: Tx,
  { checkoutId, providerPaymentId }: RefundOrder,
): Promise<string> => {
  const existing = await tx
    .select({ id: refunds.id })
    .from(refunds)
    .where(
      and(eq(refunds.checkoutId, checkoutId), eq(refunds.providerPaymentId, providerPaymentId)),
    );
  return oneRow(existing).id;
};

/** Refund webhooks name the payment and not the order, so this says which organization the payment belongs to. */
const routeRefundWebhooks = async (
  tx: Tx,
  { provider, providerPaymentId, orgId, checkoutId }: RefundOrder,
): Promise<void> => {
  await tx
    .insert(paymentRoutes)
    .values({ provider, providerRef: providerPaymentId, orgId, checkoutId })
    .onConflictDoNothing();
};

/** A payment that never became a sale is owed back whole. */
const oweUnusedPayment = async (
  tx: Tx,
  refundId: string,
  { orgId, currency, amountMinor }: RefundOrder,
): Promise<void> => {
  await postEntry(tx, {
    orgId,
    kind: JOURNAL_ENTRY_KIND.PAYMENT_TO_REFUND,
    referenceId: refundId,
    currency,
    postings: paymentToRefundPostings(amountMinor),
  });
};

const lockRefund = async (tx: Tx, refundId: string) => {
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
  return refund;
};

const updateRefund = async (
  tx: Tx,
  refundId: string,
  changes: Partial<typeof refunds.$inferInsert>,
): Promise<void> => {
  await tx.update(refunds).set(changes).where(eq(refunds.id, refundId));
};
