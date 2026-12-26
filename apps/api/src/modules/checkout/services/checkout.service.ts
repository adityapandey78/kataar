import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import {
  CHECKOUT_ERROR,
  CHECKOUT_STATUS,
  type CheckoutView,
  type PaymentProviderName,
  PAYMENTS_ERROR,
  PERMISSION,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { oneRow } from '@/common/db/db.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { checkouts, holds, paymentRoutes, refunds } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ConflictError, DomainError, UpstreamError } from '@/common/errors/domain-error.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { ENV, type Env } from '@/config/env.js';
import { buyerScope } from '@/modules/auth/helpers/permissions.js';
import { toVisibleStatus } from '@/modules/checkout/domain/checkout-lifecycle.js';
import { HoldsService } from '@/modules/inventory/services/holds.service.js';
import { PaymentProviderError } from '@/modules/payments/providers/payment-provider.js';
import { PaymentProviders } from '@/modules/payments/services/payment-providers.js';
import type { PaymentProvider, ProviderPayment } from '@/modules/payments/types/providers.js';

/**
 * A buyer paying for a hold: opens the payment at the provider while the hold is still active. What the provider then
 * reports is PaymentEventsService's work, and giving money back is RefundsService's.
 */
@Injectable()
export class CheckoutService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly holdsService: HoldsService,
    private readonly providers: PaymentProviders,
  ) {}

  /** Opens a payment for a hold, or returns the checkout already open for it (`created: false`). */
  async start(principal: Principal, holdId: string, providerName: PaymentProviderName) {
    const { orgId } = principal;
    const buyerId = buyerScope(principal, PERMISSION.SALE_OPERATE);
    const provider = this.providers.find(providerName);
    if (!provider) {
      throw new DomainError(
        PAYMENTS_ERROR.PROVIDER_UNAVAILABLE,
        `Payments through ${providerName} are not available`,
      );
    }

    const opening = await this.tenantDb.withTenant(orgId, (tx) =>
      this.findOrCreateCheckout(tx, orgId, holdId, buyerId, providerName),
    );
    // Asked again for a checkout already past opening: answer with it as it is now.
    if (opening.status !== CHECKOUT_STATUS.OPENING) {
      return { checkout: await this.get(orgId, opening.id), created: false };
    }
    const clientParams = await this.openPayment(orgId, holdId, opening, provider);
    if (clientParams === null) {
      return { checkout: await this.get(orgId, opening.id), created: false };
    }

    const checkout: CheckoutView = {
      id: opening.id,
      holdId,
      provider: providerName,
      status: toVisibleStatus(
        CHECKOUT_STATUS.AWAITING_PAYMENT,
        opening.expiresAt,
        this.clock.now(),
      ),
      amountMinor: opening.amountMinor,
      currency: opening.currency,
      clientParams,
      bookingId: null,
      failureReason: null,
      createdAt: opening.createdAt,
      expiresAt: opening.expiresAt,
      refunds: [],
    };
    return { checkout, created: opening.isNew };
  }

  /** The hold is locked, so of two requests for it the second finds the checkout of the first. */
  private async findOrCreateCheckout(
    tx: Tx,
    orgId: string,
    holdId: string,
    buyerId: string | null,
    providerName: PaymentProviderName,
  ) {
    const hold = await this.holdsService.lockForCheckout(tx, holdId, buyerId);
    const { currency, expiresAt } = hold;
    const columns = {
      id: checkouts.id,
      provider: checkouts.provider,
      status: checkouts.status,
      amountMinor: checkouts.amountMinor,
      createdAt: checkouts.createdAt,
    };
    if (hold.checkoutId !== null) {
      const existing = oneRow(
        await tx.select(columns).from(checkouts).where(eq(checkouts.id, hold.checkoutId)),
      );
      if (existing.provider !== providerName) {
        throw new ConflictError(
          CHECKOUT_ERROR.EXISTS,
          'A payment for these tickets is open already. Finish that one, or wait until your time runs out.',
        );
      }
      return { ...existing, currency, expiresAt, isNew: false };
    }

    if (hold.totalMinor === 0) {
      throw new DomainError(
        CHECKOUT_ERROR.NOTHING_TO_PAY,
        'These tickets are free; claim them instead',
      );
    }
    const created = oneRow(
      await tx
        .insert(checkouts)
        .values({
          orgId,
          holdId,
          provider: providerName,
          amountMinor: hold.totalMinor + hold.bookingFeeMinor,
          currency,
          feeBps: this.env.PLATFORM_FEE_BPS,
        })
        .returning(columns),
    );
    await this.holdsService.setCheckout(tx, holdId, created.id);
    return { ...created, currency, expiresAt, isNew: true };
  }

  /**
   * Opens the provider payment for a checkout still opening, and returns what the buyer pays with (null if the
   * checkout moved on meanwhile). Safe to repeat: a retry of the same request opens it.
   */
  private async openPayment(
    orgId: string,
    holdId: string,
    {
      id: checkoutId,
      amountMinor,
      currency,
    }: { id: string; amountMinor: number; currency: string },
    provider: PaymentProvider,
  ): Promise<Record<string, string> | null> {
    let payment: ProviderPayment;
    try {
      payment = await provider.createPayment({ checkoutId, amountMinor, currency });
    } catch (error) {
      if (!(error instanceof PaymentProviderError)) {
        throw error;
      }
      if (error.retryable) {
        throw new UpstreamError(
          PAYMENTS_ERROR.PROVIDER_UNAVAILABLE,
          'The payment company is not answering right now. Nothing was charged. Your tickets stay held until your time runs out, so try again in a moment.',
        );
      }
      await this.tenantDb.withTenant(orgId, (tx) =>
        this.markFailed(tx, checkoutId, holdId, error.message),
      );
      throw new UpstreamError(
        PAYMENTS_ERROR.PROVIDER_REFUSED,
        'The payment company could not open this payment. Nothing was charged. Try once more.',
      );
    }
    return this.tenantDb.withTenant(orgId, (tx) =>
      this.recordPayment(tx, orgId, checkoutId, provider.name, payment),
    );
  }

  private async markFailed(
    tx: Tx,
    checkoutId: string,
    holdId: string,
    failureReason: string,
  ): Promise<void> {
    const [failed] = await tx
      .update(checkouts)
      .set({ status: CHECKOUT_STATUS.FAILED, failureReason, updatedAt: this.clock.now() })
      .where(isStillOpening(checkoutId))
      .returning({ id: checkouts.id });
    // Frees the hold for another try or a direct sale. Not when another request opened a payment meanwhile, which somebody may be paying
    if (failed) {
      await this.holdsService.setCheckout(tx, holdId, null);
    }
  }

  /**
   * Requests racing for the same hold may each open a payment (Razorpay orders have no idempotency key). The first
   * to record its order wins; the others answer with that one, and their orders are never shown to a buyer.
   */
  private async recordPayment(
    tx: Tx,
    orgId: string,
    checkoutId: string,
    provider: PaymentProviderName,
    { providerOrderRef, clientParams }: ProviderPayment,
  ): Promise<Record<string, string> | null> {
    const [opened] = await tx
      .update(checkouts)
      .set({
        status: CHECKOUT_STATUS.AWAITING_PAYMENT,
        providerOrderRef,
        clientParams,
        updatedAt: this.clock.now(),
      })
      .where(isStillOpening(checkoutId))
      .returning({ clientParams: checkouts.clientParams });
    if (!opened) {
      const recorded = oneRow(
        await tx
          .select({ clientParams: checkouts.clientParams })
          .from(checkouts)
          .where(eq(checkouts.id, checkoutId)),
      );
      return recorded.clientParams;
    }
    await tx
      .insert(paymentRoutes)
      .values({ provider, providerRef: providerOrderRef, orgId, checkoutId })
      .onConflictDoNothing();
    return opened.clientParams;
  }

  /** With `buyerId`, only a checkout of that buyer's own hold. */
  async get(
    orgId: string,
    checkoutId: string,
    buyerId: string | null = null,
  ): Promise<CheckoutView> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const checkout = firstOrNotFound(
        await tx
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
          .where(
            and(
              eq(checkouts.id, checkoutId),
              buyerId === null ? undefined : eq(holds.buyerId, buyerId),
            ),
          ),
        'Checkout',
      );
      const refundsOfCheckout = await tx
        .select({
          id: refunds.id,
          reason: refunds.reason,
          status: refunds.status,
          amountMinor: refunds.amountMinor,
        })
        .from(refunds)
        .where(eq(refunds.checkoutId, checkoutId))
        .orderBy(asc(refunds.createdAt));
      return {
        ...checkout,
        status: toVisibleStatus(checkout.status, checkout.expiresAt, this.clock.now()),
        refunds: refundsOfCheckout,
      };
    });
  }
}

const isStillOpening = (checkoutId: string) =>
  and(eq(checkouts.id, checkoutId), eq(checkouts.status, CHECKOUT_STATUS.OPENING));
