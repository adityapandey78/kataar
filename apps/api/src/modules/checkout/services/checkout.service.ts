import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { and, asc, eq } from 'drizzle-orm';
import { auditActorFor } from '../../../common/audit/audit-actor.js';
import { AuditService } from '../../../common/audit/audit.service.js';
import { CLOCK, type Clock } from '../../../common/clock/clock.js';
import { type RefundReason, type RefundStatus } from '../../../common/constants/checkout.js';
import { type PaymentProviderName } from '../../../common/constants/payments.js';
import { DB, type Db, oneRow, type Tx } from '../../../common/db/db.js';
import { checkouts, holds, paymentRoutes, refunds } from '../../../common/db/schema/index.js';
import { TenantDb } from '../../../common/db/tenant-db.service.js';
import { BadRequestError, ConflictError, DomainError, UpstreamError } from '../../../common/errors/domain-error.js';
import type { Principal } from '../../../common/types/principal.js';
import { ENV, type Env } from '../../../config/env.js';
import { assertManager, buyerScope } from '../../auth/helpers/permissions.js';
import { BookingsService } from '../../inventory/services/bookings.service.js';
import { HoldsService } from '../../inventory/services/holds.service.js';
import { salePostings } from '../../ledger/domain/postings.js';
import { postEntry } from '../../ledger/services/ledger.js';
import { type CapturedPayment, InvalidWebhookError, type PaymentEvent, type PaymentProvider, PaymentProviderError, type ProviderPayment, type WebhookHeaders } from '../../payments/providers/payment-provider.js';
import { PaymentProviders } from '../../payments/services/payment-providers.js';
import { actionForPaymentEvent, type VisibleCheckoutStatus, visibleStatus } from '../domain/checkout-lifecycle.js';
import { type RefundOrder, RefundsService } from './refunds.service.js';

type PaymentAttemptEvent = Extract<PaymentEvent, { kind: 'payment_captured' | 'payment_failed' }>;

/** A checkout as the API shows it. */
export interface CheckoutView {
  id: string;
  holdId: string;
  provider: PaymentProviderName;
  status: VisibleCheckoutStatus;
  amountMinor: number;
  currency: string;
  clientParams: Record<string, string> | null;
  bookingId: string | null;
  failureReason: string | null;
  createdAt: Date;
  /** When the hold, and with it the chance to pay, runs out. */
  expiresAt: Date;
  refunds: { id: string; reason: RefundReason; status: RefundStatus; amountMinor: number }[];
}

/**
 * A buyer paying for a hold. The payment is opened at the provider while the hold is still active; the provider's
 * webhook then settles it in one transaction (booking, ledger entry, checkout) or, when the money can no longer
 * become a booking, starts its refund.
 */
@Injectable()
export class CheckoutService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(DB) private readonly db: Db,
    private readonly tenantDb: TenantDb,
    private readonly holdsService: HoldsService,
    private readonly bookingsService: BookingsService,
    private readonly providers: PaymentProviders,
    private readonly refundsService: RefundsService,
    private readonly audit: AuditService,
  ) {}

  /** Opens a payment for a hold, or returns the checkout already open for it (`created: false`). */
  async start(principal: Principal, holdId: string, providerName: PaymentProviderName) {
    const buyerId = buyerScope(principal);
    const provider = this.providers.find(providerName);
    if (!provider) throw new DomainError('payments.provider_unavailable', `Payments through ${providerName} are not available`);
    const { orgId } = principal;

    const opening = await this.tenantDb.withTenant(orgId, async (tx) => {
      const hold = await this.holdsService.lockForCheckout(tx, holdId, buyerId);
      const columns = { id: checkouts.id, provider: checkouts.provider, status: checkouts.status, createdAt: checkouts.createdAt };
      if (hold.checkoutId !== null) {
        const existing = oneRow(await tx.select(columns).from(checkouts).where(eq(checkouts.id, hold.checkoutId)));
        if (existing.provider !== providerName) throw new ConflictError('checkout.exists', `This hold is being paid for through ${existing.provider}`);
        return { ...existing, ...hold, holdId, created: false };
      }
      if (hold.totalMinor === 0) throw new DomainError('checkout.nothing_to_pay', 'These tickets are free; claim them instead');
      const checkout = oneRow(
        await tx
          .insert(checkouts)
          .values({ orgId, holdId, provider: providerName, amountMinor: hold.totalMinor, currency: hold.currency, feeBps: this.env.PLATFORM_FEE_BPS })
          .returning(columns),
      );
      await this.holdsService.setCheckout(tx, holdId, checkout.id);
      return { ...checkout, ...hold, holdId, created: true };
    });

    // Asked again for a checkout already past opening: answer with it as it is now.
    if (opening.status !== 'opening') return { checkout: await this.get(orgId, opening.id), created: false };
    const clientParams = await this.openPayment(orgId, opening, provider);
    if (clientParams === null) return { checkout: await this.get(orgId, opening.id), created: false };
    const checkout: CheckoutView = {
      id: opening.id,
      holdId,
      provider: providerName,
      status: visibleStatus('awaiting_payment', opening.expiresAt, this.clock.now()),
      amountMinor: opening.totalMinor,
      currency: opening.currency,
      clientParams,
      bookingId: null,
      failureReason: null,
      createdAt: opening.createdAt,
      expiresAt: opening.expiresAt,
      refunds: [],
    };
    return { checkout, created: opening.created };
  }

  /**
   * Refunds a sold booking in full: the booking is cancelled and its seats go back on sale now, and the money goes back
   * to the buyer through the provider (a durable workflow). Asking again changes nothing.
   */
  async refund(principal: Principal, checkoutId: string) {
    assertManager(principal);
    const { orgId } = principal;
    const refundOrder = await this.tenantDb.withTenant(orgId, async (tx): Promise<RefundOrder | null> => {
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
      if (!checkout) throw new NotFoundException('Checkout not found');
      if (checkout.providerPaymentId === null) throw new ConflictError('checkout.not_refundable', 'This checkout was never paid');
      const order: RefundOrder = {
        orgId,
        checkoutId,
        provider: checkout.provider,
        providerPaymentId: checkout.providerPaymentId,
        amountMinor: checkout.amountMinor,
        currency: checkout.currency,
        reason: 'organizer_request',
      };
      switch (checkout.status) {
        case 'completed':
          await this.refundsService.record(tx, order);
          await this.audit.record(tx, orgId, {
            actor: auditActorFor(principal),
            action: 'booking.refunded',
            target: { type: 'booking', id: checkout.bookingId ?? checkoutId },
            metadata: { checkoutId, amountMinor: checkout.amountMinor, currency: checkout.currency },
          });
          return order;
        case 'refunding':
          // Already recorded. Starting its workflow again is a no-op, or resumes one that never started.
          return order;
        case 'refunded':
          return null;
        case 'opening':
        case 'awaiting_payment':
        case 'failed':
          throw new ConflictError('checkout.not_refundable', 'This checkout was never paid');
      }
    });
    if (refundOrder) await this.refundsService.start(refundOrder);
    return this.get(orgId, checkoutId);
  }

  /** With `buyerId`, only a checkout of that buyer's own hold. */
  async get(orgId: string, checkoutId: string, buyerId: string | null = null): Promise<CheckoutView> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const [checkout] = await tx
        .select({
          id: checkouts.id,
          holdId: checkouts.holdId,
          provider: checkouts.provider,
          status: checkouts.status,
          amountMinor: checkouts.amountMinor,
          currency: checkouts.currency,
          clientParams: checkouts.clientParams,
          bookingId: checkouts.bookingId,
          failureReason: checkouts.failureReason,
          createdAt: checkouts.createdAt,
          expiresAt: holds.expiresAt,
        })
        .from(checkouts)
        .innerJoin(holds, eq(holds.id, checkouts.holdId))
        .where(and(eq(checkouts.id, checkoutId), buyerId === null ? undefined : eq(holds.buyerId, buyerId)));
      if (!checkout) throw new NotFoundException('Checkout not found');
      const refundList = await tx
        .select({ id: refunds.id, reason: refunds.reason, status: refunds.status, amountMinor: refunds.amountMinor })
        .from(refunds)
        .where(eq(refunds.checkoutId, checkoutId))
        .orderBy(asc(refunds.createdAt));
      return { ...checkout, status: visibleStatus(checkout.status, checkout.expiresAt, this.clock.now()), refunds: refundList };
    });
  }

  /** Verifies and acts on a provider webhook. Anything that is not Kataar's is acknowledged and dropped. */
  async receiveWebhook(provider: PaymentProvider, rawBody: Buffer | undefined, headers: WebhookHeaders): Promise<void> {
    let event: PaymentEvent | null;
    try {
      if (!rawBody) throw new InvalidWebhookError('The webhook has no body');
      event = provider.parseWebhook(rawBody, headers, this.clock.now());
    } catch (error) {
      if (error instanceof InvalidWebhookError) throw new BadRequestError('webhook.invalid', 'The webhook signature or body is invalid');
      throw error;
    }
    if (!event) return;

    switch (event.kind) {
      case 'payment_captured':
      case 'payment_failed': {
        const refund = await this.applyPaymentAttempt(provider.name, event);
        if (refund) await this.refundsService.start(refund);
        return;
      }
      case 'refund_succeeded':
      case 'refund_failed': {
        // A refund made outside Kataar (the provider's dashboard) carries no refund id of ours.
        if (event.refundRef === null || !isUUID(event.refundRef)) return;
        const route = await this.routeOf(provider.name, event.providerPaymentId);
        const outcome = event.kind === 'refund_succeeded' ? 'succeeded' : 'failed';
        if (route) await this.refundsService.settle(route.orgId, event.refundRef, outcome, event.providerRefundId);
        return;
      }
    }
  }

  /**
   * Acts on a payment found by reconciliation exactly as if its webhook had arrived (which is safe to repeat).
   * Returns the refund the caller must start, if the money cannot become a booking.
   */
  reconcilePayment(provider: PaymentProviderName, payment: CapturedPayment): Promise<RefundOrder | null> {
    return this.applyPaymentAttempt(provider, { kind: 'payment_captured', ...payment });
  }

  private async applyPaymentAttempt(provider: PaymentProviderName, event: PaymentAttemptEvent): Promise<RefundOrder | null> {
    const route = await this.routeOf(provider, event.providerOrderRef);
    // Not ours: another app on the same provider account.
    return route ? this.onPaymentAttempt(route.orgId, route.checkoutId, provider, event) : null;
  }

  /**
   * Opens the provider payment for a checkout still opening, and returns what the buyer pays with (null if the
   * checkout moved on meanwhile). Safe to repeat: a retry of the same request opens it.
   */
  private async openPayment(
    orgId: string,
    checkout: { id: string; holdId: string; totalMinor: number; currency: string },
    provider: PaymentProvider,
  ): Promise<Record<string, string> | null> {
    const checkoutId = checkout.id;
    let payment: ProviderPayment;
    try {
      payment = await provider.createPayment({ checkoutId, amountMinor: checkout.totalMinor, currency: checkout.currency });
    } catch (error) {
      if (!(error instanceof PaymentProviderError)) throw error;
      if (error.retryable) throw new UpstreamError('payments.provider_unavailable', `${provider.name} is not answering; try again`);
      await this.tenantDb.withTenant(orgId, async (tx) => {
        await tx
          .update(checkouts)
          .set({ status: 'failed', failureReason: error.message, updatedAt: this.clock.now() })
          .where(and(eq(checkouts.id, checkoutId), eq(checkouts.status, 'opening')));
        // Frees the hold for another try or a direct sale.
        await this.holdsService.setCheckout(tx, checkout.holdId, null);
      });
      throw new UpstreamError('payments.provider_refused', `${provider.name} refused to open this payment`);
    }

    // Requests racing for the same hold may each open a payment (Razorpay orders have no idempotency key). The first
    // to record its order wins; the others answer with that one, and their orders are never shown to a buyer.
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const [opened] = await tx
        .update(checkouts)
        .set({ status: 'awaiting_payment', providerOrderRef: payment.providerOrderRef, clientParams: payment.clientParams, updatedAt: this.clock.now() })
        .where(and(eq(checkouts.id, checkoutId), eq(checkouts.status, 'opening')))
        .returning({ clientParams: checkouts.clientParams });
      if (!opened) {
        const recorded = oneRow(await tx.select({ clientParams: checkouts.clientParams }).from(checkouts).where(eq(checkouts.id, checkoutId)));
        return recorded.clientParams;
      }
      await tx.insert(paymentRoutes).values({ provider: provider.name, providerRef: payment.providerOrderRef, orgId, checkoutId }).onConflictDoNothing();
      return opened.clientParams;
    });
  }

  /** Settles, records or ignores a payment attempt. Returns the refund to start when the money cannot become a booking. */
  private async onPaymentAttempt(
    orgId: string,
    checkoutId: string,
    provider: PaymentProviderName,
    event: PaymentAttemptEvent,
  ): Promise<RefundOrder | null> {
    const refundReason = await this.tenantDb.withTenant(orgId, async (tx): Promise<RefundReason | null> => {
      const checkout = oneRow(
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
      const decision = actionForPaymentEvent(checkout, event);
      switch (decision.action) {
        case 'ignore':
          return null;
        case 'refund':
          return decision.reason;
        case 'record_failure':
          if (event.kind === 'payment_failed') {
            await tx.update(checkouts).set({ failureReason: event.reason, updatedAt: this.clock.now() }).where(eq(checkouts.id, checkoutId));
          }
          return null;
        case 'settle':
          if (event.kind !== 'payment_captured') return null;
          if (event.amountMinor !== checkout.amountMinor || event.currency !== checkout.currency) {
            // Providers charge exactly what the order asks; anything else is a provider fault, kept for a human to see.
            throw new Error(`Checkout ${checkoutId} was paid ${event.amountMinor} ${event.currency}, not ${checkout.amountMinor} ${checkout.currency}`);
          }
          try {
            await tx.transaction((savepoint) => this.settle(savepoint, orgId, checkoutId, provider, event, checkout));
            return null;
          } catch (error) {
            // The hold expired or its seats are gone: the money cannot become a booking.
            if (error instanceof ConflictError) return 'late_payment';
            throw error;
          }
      }
    });
    if (refundReason === null || event.kind !== 'payment_captured') return null;
    return {
      orgId,
      checkoutId,
      provider,
      providerPaymentId: event.providerPaymentId,
      amountMinor: event.amountMinor,
      currency: event.currency,
      reason: refundReason,
    };
  }

  /** The sale: booking, ledger entry and completed checkout commit together or not at all. */
  private async settle(
    tx: Tx,
    orgId: string,
    checkoutId: string,
    provider: PaymentProviderName,
    event: Extract<PaymentEvent, { kind: 'payment_captured' }>,
    checkout: { holdId: string; amountMinor: number; currency: string; feeBps: number },
  ): Promise<void> {
    const booking = await this.bookingsService.confirmForCheckout(tx, orgId, checkout.holdId, checkoutId);
    await postEntry(tx, { orgId, kind: 'sale', referenceId: checkoutId, currency: checkout.currency, postings: salePostings(checkout.amountMinor, checkout.feeBps) });
    await tx
      .update(checkouts)
      .set({ status: 'completed', bookingId: booking.id, providerPaymentId: event.providerPaymentId, updatedAt: this.clock.now() })
      .where(eq(checkouts.id, checkoutId));
    // The payment's own route (refund webhooks name the payment) is written when a refund is recorded.
  }

  private async routeOf(provider: PaymentProviderName, providerRef: string) {
    const [route] = await this.db
      .select({ orgId: paymentRoutes.orgId, checkoutId: paymentRoutes.checkoutId })
      .from(paymentRoutes)
      .where(and(eq(paymentRoutes.provider, provider), eq(paymentRoutes.providerRef, providerRef)));
    return route;
  }
}
