import { DBOS } from '@dbos-inc/dbos-sdk';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, lt, sql } from 'drizzle-orm';
import { REFUND_STATUS } from '@kataar/shared';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { DB, type Db } from '@/common/db/db.js';
import { checkouts, organization, refunds } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { QUICK_RETRIES } from '@/common/workflows/until-done.js';
import { WorkflowRuntime } from '@/common/workflows/workflows.module.js';
import { EventRefundsService } from '@/modules/checkout/services/event-refunds.service.js';
import { PaymentEventsService } from '@/modules/checkout/services/payment-events.service.js';
import { type RefundOrder, RefundsService } from '@/modules/checkout/services/refunds.service.js';
import type { PaymentProvider } from '@/modules/payments/providers/payment-provider.js';
import { PaymentProviders } from '@/modules/payments/services/payment-providers.js';

/** How far back each run looks. Runs overlap on purpose: replaying a payment is safe, missing one is not. */
const LOOKBACK_MS = 48 * 60 * 60 * 1000;
/** How long the orders of a cancelled event are looked for once more. */
const CANCELLED_MS = 7 * 24 * 60 * 60 * 1000;
/** A pending refund this old may be one a crash left unstarted. Compared on the database clock, like `created_at`. */
const UNSTARTED_AFTER = sql`now() - interval '15 minutes'`;

interface ReconciliationReport {
  paymentsChecked: number;
  /** Payments that could not be applied (logged); the next run tries them again. */
  failures: number;
  /** Refunds started or confirmed running: late or duplicate payments found, and refunds a crash left unstarted. */
  refunds: number;
}

/**
 * The backstop for lost webhooks and crashes, run daily: every payment the providers captured recently goes through
 * the same path as its webhook (settled, refunded, or found already done), every refund recorded but never
 * started is started, and so is giving back what is left of a cancelled event.
 */
@Injectable()
export class ReconciliationService {
  private readonly logger = new Logger(ReconciliationService.name);
  private readonly workflow: (scheduledAt: Date, context: unknown) => Promise<void>;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly providers: PaymentProviders,
    private readonly paymentEvents: PaymentEventsService,
    private readonly refundsService: RefundsService,
    private readonly eventRefunds: EventRefundsService,
    runtime: WorkflowRuntime,
  ) {
    this.workflow = DBOS.registerWorkflow(
      (scheduledAt: Date, _context: unknown) => this.reconcile(scheduledAt),
      { name: 'reconcile' },
    );
    runtime.schedule({
      scheduleName: 'daily-reconciliation',
      workflowFn: this.workflow,
      schedule: '30 3 * * *',
      cronTimezone: 'Asia/Kolkata',
    });
  }

  /** Runs a reconciliation now and waits for it to finish. */
  async runNow(): Promise<void> {
    const handle = await DBOS.startWorkflow(this.workflow)(this.clock.now(), null);
    await handle.getResult();
  }

  private async reconcile(until: Date): Promise<void> {
    const from = new Date(until.getTime() - LOOKBACK_MS);
    const report: ReconciliationReport = { paymentsChecked: 0, failures: 0, refunds: 0 };
    // First what is ours to finish: a provider that does not answer ends this run. A crash right after an event was cancelled, or a sale by
    // a server that did not know it could be. With nothing left, this does nothing
    const cancelled = await DBOS.runStep(
      () => this.eventRefunds.cancelledSince(new Date(until.getTime() - CANCELLED_MS)),
      { name: 'cancelled_events', ...QUICK_RETRIES },
    );
    for (const event of cancelled) {
      await this.eventRefunds.start(event, until.toISOString());
    }
    const pending = await DBOS.runStep(() => this.pendingRefunds(), {
      name: 'pending_refunds',
      ...QUICK_RETRIES,
    });
    // A refund already running is not started twice: its workflow id comes from its payment and attempt.
    await this.startRefunds(pending);
    report.refunds += pending.length;
    for (const provider of this.providers.all()) {
      let cursor: string | null = null;
      do {
        const page = await DBOS.runStep(() => this.replayPage(provider, from, until, cursor), {
          name: `replay_${provider.name}`,
          retriesAllowed: true,
          maxAttempts: 5,
          intervalSeconds: 2,
          backoffRate: 2,
        });
        report.paymentsChecked += page.checked;
        report.failures += page.failures;
        await this.startRefunds(page.refunds);
        report.refunds += page.refunds.length;
        cursor = page.nextCursor;
      } while (cursor !== null);
    }
    this.logger.log(`Reconciliation up to ${until.toISOString()}: ${JSON.stringify(report)}`);
  }

  // ponytail: one transaction per listed payment, about 1M a night at full scale; skip payments already settled with
  // one query per page (needs separate order and payment routes for Stripe) when the nightly run grows past an hour.
  private async replayPage(
    provider: PaymentProvider,
    from: Date,
    until: Date,
    cursor: string | null,
  ) {
    const page = await provider.listCapturedPayments(from, until, cursor);
    let failures = 0;
    const toRefund: RefundOrder[] = [];
    for (const payment of page.payments) {
      try {
        const refund = await this.paymentEvents.reconcilePayment(provider.name, payment);
        if (refund) {
          toRefund.push(refund);
        }
      } catch (error) {
        // One bad payment (an amount mismatch, a deadlock) must not stop the rest.
        failures++;
        this.logger.error(
          `Could not reconcile ${provider.name} payment ${payment.providerPaymentId}`,
          error,
        );
      }
    }
    return {
      checked: page.payments.length,
      failures,
      refunds: toRefund,
      nextCursor: page.nextCursor,
    };
  }

  /** Workflows may start other workflows; steps may not. */
  private async startRefunds(orders: RefundOrder[]): Promise<void> {
    for (const order of orders) {
      await this.refundsService.start(order);
    }
  }

  /** Refunds still pending well after they were recorded: most are waiting on the provider, a few were never started. */
  // ponytail: one query per organization; keep a platform list of pending refunds once there are tens of thousands of
  // organizations.
  private async pendingRefunds(): Promise<RefundOrder[]> {
    const orders: RefundOrder[] = [];
    for (const { orgId } of await this.db.select({ orgId: organization.id }).from(organization)) {
      const pending = await this.tenantDb.withTenant(orgId, (tx) =>
        tx
          .select({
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
          .where(
            and(eq(refunds.status, REFUND_STATUS.PENDING), lt(refunds.createdAt, UNSTARTED_AFTER)),
          ),
      );
      orders.push(...pending.map((refund) => ({ orgId, ...refund })));
    }
    return orders;
  }
}
