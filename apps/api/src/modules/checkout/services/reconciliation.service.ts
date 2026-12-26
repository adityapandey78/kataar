import { DBOS } from '@dbos-inc/dbos-sdk';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { subMilliseconds } from 'date-fns';
import { and, eq, lt, sql } from 'drizzle-orm';
import { DAY_MS, HOUR_MS, REFUND_STATUS } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { DB } from '@/common/db/db.js';
import { checkouts, organization, refunds } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Clock } from '@/common/types/clock.js';
import type { Db, Tx } from '@/common/types/db.js';
import { QUICK_RETRIES } from '@/common/workflows/until-done.js';
import { WorkflowRuntime } from '@/common/workflows/workflows.module.js';
import { EventRefundsService } from '@/modules/checkout/services/event-refunds.service.js';
import { PaymentEventsService } from '@/modules/checkout/services/payment-events.service.js';
import { RefundsService } from '@/modules/checkout/services/refunds.service.js';
import type { ReconciliationReport, RefundOrder } from '@/modules/checkout/types/services.js';
import { PaymentProviders } from '@/modules/payments/services/payment-providers.js';
import type { PaymentProvider } from '@/modules/payments/types/providers.js';

/** How far back each run looks. Runs overlap on purpose: replaying a payment is safe, missing one is not. */
const LOOKBACK_MS = 48 * HOUR_MS;
/** How long the orders of a cancelled event are looked for once more. */
const CANCELLED_MS = 7 * DAY_MS;
/** A pending refund this old may be one a crash left unstarted. Compared on the database clock, like `created_at`. */
const UNSTARTED_AFTER = sql`now() - interval '15 minutes'`;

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

  /** For tests: runs a reconciliation now and waits for it to finish. */
  async runNow(): Promise<void> {
    const handle = await DBOS.startWorkflow(this.workflow)(this.clock.now(), null);
    await handle.getResult();
  }

  private async reconcile(until: Date): Promise<void> {
    // First what is ours to finish: a provider that does not answer ends this run.
    await this.finishCancelledEvents(until);
    let report: ReconciliationReport = {
      paymentsChecked: 0,
      failures: 0,
      refunds: await this.startUnstartedRefunds(),
    };
    for (const provider of this.providers.all()) {
      report = addReports(report, await this.replayPayments(provider, until));
    }
    this.logger.log(`Reconciliation up to ${until.toISOString()}: ${JSON.stringify(report)}`);
  }

  /**
   * For a crash right after an event was cancelled, and for a sale by a server that did not know yet that it was. With
   * nothing left to give back, this does nothing.
   */
  private async finishCancelledEvents(until: Date): Promise<void> {
    const cancelled = await DBOS.runStep(
      () => this.eventRefunds.loadCancelledSince(subMilliseconds(until, CANCELLED_MS)),
      { name: 'cancelled_events', ...QUICK_RETRIES },
    );
    for (const event of cancelled) {
      await this.eventRefunds.startOnePass(event, until.toISOString());
    }
  }

  /** Returns how many. One already running is not started twice: its workflow id comes from its payment and attempt. */
  private async startUnstartedRefunds(): Promise<number> {
    const pending = await DBOS.runStep(() => this.loadPendingRefunds(), {
      name: 'pending_refunds',
      ...QUICK_RETRIES,
    });
    await this.startRefunds(pending);
    return pending.length;
  }

  private async replayPayments(
    provider: PaymentProvider,
    until: Date,
  ): Promise<ReconciliationReport> {
    const from = subMilliseconds(until, LOOKBACK_MS);
    let report: ReconciliationReport = { paymentsChecked: 0, failures: 0, refunds: 0 };
    let cursor: string | null = null;
    do {
      const page = await DBOS.runStep(() => this.replayPage(provider, from, until, cursor), {
        name: `replay_${provider.name}`,
        retriesAllowed: true,
        maxAttempts: 5,
        intervalSeconds: 2,
        backoffRate: 2,
      });
      await this.startRefunds(page.refunds);
      report = addReports(report, {
        paymentsChecked: page.checked,
        failures: page.failures,
        refunds: page.refunds.length,
      });
      cursor = page.nextCursor;
    } while (cursor !== null);
    return report;
  }

  // ponytail: one transaction per listed payment, about 1M a night at full scale; skip payments already settled with
  // one query per page (needs separate order and payment routes for Stripe) when the nightly run grows past an hour.
  private async replayPage(
    provider: PaymentProvider,
    from: Date,
    until: Date,
    cursor: string | null,
  ) {
    const { payments, nextCursor } = await provider.listCapturedPayments(from, until, cursor);
    let failures = 0;
    const toRefund: RefundOrder[] = [];
    for (const payment of payments) {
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
    return { checked: payments.length, failures, refunds: toRefund, nextCursor };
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
  private async loadPendingRefunds(): Promise<RefundOrder[]> {
    const organizations = await this.db.select({ orgId: organization.id }).from(organization);
    const orders: RefundOrder[] = [];
    for (const { orgId } of organizations) {
      const pending = await this.tenantDb.withTenant(orgId, selectPendingRefunds);
      orders.push(...pending.map((refund) => ({ orgId, ...refund })));
    }
    return orders;
  }
}

const selectPendingRefunds = async (tx: Tx) =>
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
    .where(and(eq(refunds.status, REFUND_STATUS.PENDING), lt(refunds.createdAt, UNSTARTED_AFTER)));

const addReports = (
  one: ReconciliationReport,
  other: ReconciliationReport,
): ReconciliationReport => ({
  paymentsChecked: one.paymentsChecked + other.paymentsChecked,
  failures: one.failures + other.failures,
  refunds: one.refunds + other.refunds,
});
