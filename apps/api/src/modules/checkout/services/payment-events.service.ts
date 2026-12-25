import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import {
  CHECKOUT_STATUS,
  type PaymentProviderName,
  REFUND_REASON,
  REFUND_STATUS,
  type RefundReason,
  WEBHOOK_ERROR,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { JOURNAL_ENTRY_KIND } from '@/common/constants/ledger.js';
import { PAYMENT_EVENT_KIND } from '@/common/constants/payments.js';
import { DB, oneRow } from '@/common/db/db.js';
import { checkouts, paymentRoutes } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { BadRequestError, ConflictError } from '@/common/errors/domain-error.js';
import type { Clock } from '@/common/types/clock.js';
import type { Db, Tx } from '@/common/types/db.js';
import { PAYMENT_EVENT_ACTION } from '@/modules/checkout/constants/checkout.js';
import { decidePaymentAction } from '@/modules/checkout/domain/checkout-lifecycle.js';
import { parseRefundRef } from '@/modules/checkout/domain/refund-attempts.js';
import { RefundsService } from '@/modules/checkout/services/refunds.service.js';
import type {
  PaymentAttemptEvent,
  PaymentRoute,
  RefundOrder,
} from '@/modules/checkout/types/services.js';
import { BookingsService } from '@/modules/inventory/services/bookings.service.js';
import { bookingFeePostings, salePostings } from '@/modules/ledger/domain/postings.js';
import { postEntry } from '@/modules/ledger/services/ledger.js';
import { InvalidWebhookError } from '@/modules/payments/providers/payment-provider.js';
import type {
  CapturedPayment,
  PaymentCapturedEvent,
  PaymentEvent,
  PaymentFailedEvent,
  PaymentProvider,
  RefundEvent,
  WebhookHeaders,
} from '@/modules/payments/types/providers.js';

/**
 * What payment providers report, by webhook or found by reconciliation. A captured payment settles its checkout in one
 * transaction (booking, ledger entry, checkout) or, when the money can no longer become a booking, starts its refund.
 */
@Injectable()
export class PaymentEventsService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(DB) private readonly db: Db,
    private readonly tenantDb: TenantDb,
    private readonly bookingsService: BookingsService,
    private readonly refundsService: RefundsService,
  ) {}

  /** Verifies and acts on a provider webhook. Anything that is not Kataar's is acknowledged and dropped. */
  async receiveWebhook(
    provider: PaymentProvider,
    rawBody: Buffer | undefined,
    headers: WebhookHeaders,
  ): Promise<void> {
    const event = this.readWebhook(provider, rawBody, headers);
    if (!event) {
      return;
    }

    switch (event.kind) {
      case PAYMENT_EVENT_KIND.PAYMENT_CAPTURED:
      case PAYMENT_EVENT_KIND.PAYMENT_FAILED: {
        const refund = await this.applyPaymentAttempt(provider.name, event);
        if (refund) {
          await this.refundsService.start(refund);
        }
        return;
      }
      case PAYMENT_EVENT_KIND.REFUND_SUCCEEDED:
      case PAYMENT_EVENT_KIND.REFUND_FAILED:
        return this.applyRefundReport(provider.name, event);
    }
  }

  /**
   * Acts on a payment found by reconciliation exactly as if its webhook had arrived (which is safe to repeat).
   * Returns the refund the caller must start, if the money cannot become a booking.
   */
  reconcilePayment(
    provider: PaymentProviderName,
    payment: CapturedPayment,
  ): Promise<RefundOrder | null> {
    return this.applyPaymentAttempt(provider, {
      kind: PAYMENT_EVENT_KIND.PAYMENT_CAPTURED,
      ...payment,
    });
  }

  private readWebhook(
    provider: PaymentProvider,
    rawBody: Buffer | undefined,
    headers: WebhookHeaders,
  ): PaymentEvent | null {
    try {
      if (!rawBody) {
        throw new InvalidWebhookError('The webhook has no body');
      }
      return provider.parseWebhook(rawBody, headers, this.clock.now());
    } catch (error) {
      if (error instanceof InvalidWebhookError) {
        throw new BadRequestError(
          WEBHOOK_ERROR.INVALID,
          'The webhook signature or body is invalid',
        );
      }
      throw error;
    }
  }

  /** Returns the refund to start, if the money cannot become a booking. */
  private async applyPaymentAttempt(
    provider: PaymentProviderName,
    event: PaymentAttemptEvent,
  ): Promise<RefundOrder | null> {
    const route = await this.findRoute(provider, event.providerOrderRef);
    // Not ours: another app on the same provider account.
    if (!route) {
      return null;
    }
    switch (event.kind) {
      case PAYMENT_EVENT_KIND.PAYMENT_FAILED:
        await this.recordFailure(route, event);
        return null;
      case PAYMENT_EVENT_KIND.PAYMENT_CAPTURED:
        return this.applyCapturedPayment(route, provider, event);
    }
  }

  private recordFailure(
    { orgId, checkoutId }: PaymentRoute,
    event: PaymentFailedEvent,
  ): Promise<void> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const checkout = await lockCheckout(tx, checkoutId);
      const { action } = decidePaymentAction(checkout, event);
      if (action !== PAYMENT_EVENT_ACTION.RECORD_FAILURE) {
        return;
      }
      await tx
        .update(checkouts)
        .set({ failureReason: event.reason, updatedAt: this.clock.now() })
        .where(eq(checkouts.id, checkoutId));
    });
  }

  private async applyCapturedPayment(
    route: PaymentRoute,
    provider: PaymentProviderName,
    event: PaymentCapturedEvent,
  ): Promise<RefundOrder | null> {
    const refundReason = await this.tenantDb.withTenant(route.orgId, (tx) =>
      this.settleOrGiveReason(tx, route, event),
    );
    if (refundReason === null) {
      return null;
    }
    return {
      orgId: route.orgId,
      checkoutId: route.checkoutId,
      provider,
      providerPaymentId: event.providerPaymentId,
      amountMinor: event.amountMinor,
      currency: event.currency,
      reason: refundReason,
    };
  }

  /** Null when the payment is settled, now or before. Otherwise why it has to go back. */
  private async settleOrGiveReason(
    tx: Tx,
    route: PaymentRoute,
    event: PaymentCapturedEvent,
  ): Promise<RefundReason | null> {
    const checkout = await lockCheckout(tx, route.checkoutId);
    const decision = decidePaymentAction(checkout, event);
    switch (decision.action) {
      case PAYMENT_EVENT_ACTION.IGNORE:
      case PAYMENT_EVENT_ACTION.RECORD_FAILURE:
        return null;
      case PAYMENT_EVENT_ACTION.REFUND:
        return decision.reason;
      case PAYMENT_EVENT_ACTION.SETTLE:
        assertPaidExactly(route.checkoutId, checkout, event);
        try {
          // A savepoint: a sale that fails halfway is undone, and the checkout stays locked
          await tx.transaction((savepoint) =>
            this.completeSale(savepoint, route, checkout, event.providerPaymentId),
          );
          return null;
        } catch (error) {
          // The hold expired or its seats are gone: the money cannot become a booking.
          if (error instanceof ConflictError) {
            return REFUND_REASON.LATE_PAYMENT;
          }
          throw error;
        }
    }
  }

  /** Booking, ledger entries and completed checkout commit together or not at all. */
  private async completeSale(
    tx: Tx,
    { orgId, checkoutId }: PaymentRoute,
    checkout: { holdId: string; amountMinor: number; currency: string; feeBps: number },
    providerPaymentId: string,
  ): Promise<void> {
    const booking = await this.bookingsService.confirmForCheckout(
      tx,
      orgId,
      checkout.holdId,
      checkoutId,
    );
    await postEntry(tx, {
      orgId,
      kind: JOURNAL_ENTRY_KIND.SALE,
      referenceId: checkoutId,
      currency: checkout.currency,
      postings: salePostings(booking.totalMinor, checkout.feeBps),
    });
    const bookingFeeMinor = checkout.amountMinor - booking.totalMinor;
    if (bookingFeeMinor > 0) {
      await postEntry(tx, {
        orgId,
        kind: JOURNAL_ENTRY_KIND.BOOKING_FEE,
        referenceId: checkoutId,
        currency: checkout.currency,
        postings: bookingFeePostings(bookingFeeMinor),
      });
    }
    // The payment's own route (refund webhooks name the payment) is written when a refund is recorded.
    await tx
      .update(checkouts)
      .set({
        status: CHECKOUT_STATUS.COMPLETED,
        bookingId: booking.id,
        providerPaymentId,
        updatedAt: this.clock.now(),
      })
      .where(eq(checkouts.id, checkoutId));
  }

  private async applyRefundReport(
    provider: PaymentProviderName,
    event: RefundEvent,
  ): Promise<void> {
    // A refund made outside Kataar (the provider's dashboard) carries no name of ours.
    const attempt = parseRefundRef(event.refundRef);
    if (!attempt) {
      return;
    }
    const route = await this.findRoute(provider, event.providerPaymentId);
    if (!route) {
      return;
    }
    const outcome =
      event.kind === PAYMENT_EVENT_KIND.REFUND_SUCCEEDED
        ? REFUND_STATUS.SUCCEEDED
        : REFUND_STATUS.FAILED;
    await this.refundsService.applyOutcome(route.orgId, attempt, outcome, event.providerRefundId);
  }

  private async findRoute(
    provider: PaymentProviderName,
    providerRef: string,
  ): Promise<PaymentRoute | undefined> {
    const [route] = await this.db
      .select({ orgId: paymentRoutes.orgId, checkoutId: paymentRoutes.checkoutId })
      .from(paymentRoutes)
      .where(and(eq(paymentRoutes.provider, provider), eq(paymentRoutes.providerRef, providerRef)));
    return route;
  }
}

const lockCheckout = async (tx: Tx, checkoutId: string) =>
  oneRow(
    await tx
      .select({
        status: checkouts.status,
        providerPaymentId: checkouts.providerPaymentId,
        holdId: checkouts.holdId,
        amountMinor: checkouts.amountMinor,
        currency: checkouts.currency,
        feeBps: checkouts.feeBps,
      })
      .from(checkouts)
      .where(eq(checkouts.id, checkoutId))
      .for('update'),
  );

/** Providers charge exactly what the order asks; anything else is a provider fault, kept for a human to see. */
const assertPaidExactly = (
  checkoutId: string,
  asked: { amountMinor: number; currency: string },
  paid: { amountMinor: number; currency: string },
): void => {
  if (paid.amountMinor !== asked.amountMinor || paid.currency !== asked.currency) {
    throw new Error(
      `Checkout ${checkoutId} was paid ${paid.amountMinor} ${paid.currency}, not ${asked.amountMinor} ${asked.currency}`,
    );
  }
};
