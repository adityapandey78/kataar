import { DBOS } from '@dbos-inc/dbos-sdk';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, gt, inArray, isNotNull } from 'drizzle-orm';
import {
  AUDIT_ACTION,
  AUDIT_ACTOR_TYPE,
  AUDIT_TARGET_TYPE,
  canPayOut,
  PAYOUT_CURRENCY,
  PAYOUT_STATUS,
  type PayoutsView,
  PERMISSION,
} from '@kataar/shared';
import { AuditService } from '@/common/audit/audit.service.js';
import { CLOCK } from '@/common/clock/clock.js';
import { JOURNAL_ENTRY_KIND } from '@/common/constants/ledger.js';
import { DB, oneRow } from '@/common/db/db.js';
import {
  events,
  organization,
  payoutAccounts,
  payoutLines,
  payouts,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Clock } from '@/common/types/clock.js';
import type { Db, Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { untilDone } from '@/common/workflows/until-done.js';
import { WorkflowRuntime } from '@/common/workflows/workflows.module.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { payoutPostings, payoutReturnedPostings } from '@/modules/ledger/domain/postings.js';
import { postEntry } from '@/modules/ledger/services/ledger.js';
import { TRANSFER_OUTCOME } from '@/modules/payments/constants/transfers.js';
import { PaymentProviders } from '@/modules/payments/services/payment-providers.js';
import type { TransferAnswer } from '@/modules/payments/types/providers.js';
import {
  canReceive,
  isCooling,
  isDue,
  payableAt,
  payoutFor,
} from '@/modules/payouts/domain/payout-rules.js';
import { PayoutAccountsService } from '@/modules/payouts/services/payout-accounts.service.js';
import { owedByEvent, owedElsewhere } from '@/modules/payouts/services/shares.js';
import type { PayoutOrder } from '@/modules/payouts/types/services.js';

const LISTED_PAYOUTS = 50;

/**
 * Pays organizers their share of every event that ended two days ago. Once a day each organization's payout is written
 * down with its ledger entry, and a durable workflow of its own hands it to Razorpay exactly once.
 */
@Injectable()
export class PayoutsService {
  private readonly logger = new Logger(PayoutsService.name);
  private readonly daily: (scheduledAt: Date, context: unknown) => Promise<void>;
  private readonly send: (order: PayoutOrder) => Promise<void>;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly providers: PaymentProviders,
    private readonly accounts: PayoutAccountsService,
    private readonly audit: AuditService,
    runtime: WorkflowRuntime,
  ) {
    this.daily = DBOS.registerWorkflow(
      (_scheduledAt: Date, _context: unknown) => this.payEveryone(),
      { name: 'pay_everyone' },
    );
    this.send = DBOS.registerWorkflow((order: PayoutOrder) => this.payOut(order), {
      name: 'payout',
    });
    // In the morning, after the night's reconciliation has settled and refunded what was missed.
    runtime.schedule({
      scheduleName: 'daily-payouts',
      workflowFn: this.daily,
      schedule: '0 10 * * *',
      cronTimezone: 'Asia/Kolkata',
    });
  }

  /** Runs the day's payouts now and waits until each is written down and on its way. */
  async runNow(): Promise<void> {
    const handle = await DBOS.startWorkflow(this.daily)(this.clock.now(), null);
    await handle.getResult();
  }

  view(principal: Principal): Promise<PayoutsView> {
    assertCan(principal, PERMISSION.PAYOUT_READ);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => ({
      now: this.clock.now(),
      account: await this.accounts.view(tx),
      upcoming: (await owedByEvent(tx)).map(
        ({ event: { overAt, stopped, ...event }, amountMinor }) => ({
          event,
          amountMinor,
          payableAt: payableAt(overAt),
          stopped,
        }),
      ),
      payouts: await listed(tx),
      elsewhere: await owedElsewhere(tx),
    }));
  }

  // ponytail: one organization after the other; keep a platform list of those with an account once there are tens of
  // thousands.
  private async payEveryone(): Promise<void> {
    const organizations = await DBOS.runStep(
      () => this.db.select({ orgId: organization.id }).from(organization),
      { name: 'organizations' },
    );
    for (const { orgId } of organizations) {
      const pending = await DBOS.runStep(() => this.dueFor(orgId), { name: 'due' });
      // One already on its way is not started twice: the workflow's id is the payout's.
      for (const payoutId of pending) {
        await DBOS.startWorkflow(this.send, { workflowID: `payout:${payoutId}` })({
          orgId,
          payoutId,
        });
      }
    }
  }

  /** Every payout of the organization still to be handed over. One organization's trouble must not stop the others. */
  private async dueFor(orgId: string): Promise<string[]> {
    await this.logFailure(`follow up on the payouts of ${orgId}`, () => this.followUp(orgId));
    await this.logFailure(`check the payout account of ${orgId}`, () =>
      this.accounts.refresh(orgId),
    );
    const due = await this.logFailure(`write down the payout of ${orgId}`, () =>
      this.tenantDb.withTenant(orgId, async (tx) => {
        await this.createPayout(tx, orgId);
        const pending = await tx
          .select({ id: payouts.id })
          .from(payouts)
          .where(eq(payouts.status, PAYOUT_STATUS.PENDING));
        return pending.map(({ id }) => id);
      }),
    );
    return due ?? [];
  }

  /** For what the next day's run makes good. */
  private async logFailure<T>(what: string, work: () => Promise<T>): Promise<T | undefined> {
    try {
      return await work();
    } catch (error) {
      this.logger.error(`Could not ${what}`, error);
      return undefined;
    }
  }

  /** Records what is due, once: a second run finds nothing left to pay. */
  private async createPayout(tx: Tx, orgId: string): Promise<void> {
    // Locked, so two runs at once cannot both pay the same events
    const [account] = await tx.select().from(payoutAccounts).for('update');
    const now = this.clock.now();
    if (!account || !canReceive(account, now)) {
      return;
    }
    const due = (await owedByEvent(tx)).filter(
      (owed) => isDue(owed.event.overAt, now) && canPayOut(owed.event.stopped, owed.amountMinor),
    );
    const payout = payoutFor(
      due.map(({ event, amountMinor }) => ({ eventId: event.id, amountMinor })),
    );
    if (!payout) {
      return;
    }
    const { amountMinor, lines } = payout;
    const { id } = oneRow(
      await tx
        .insert(payouts)
        .values({
          orgId,
          providerAccountId: account.providerAccountId,
          amountMinor,
          currency: PAYOUT_CURRENCY,
          createdAt: now,
        })
        .returning({ id: payouts.id }),
    );
    await tx.insert(payoutLines).values(lines.map((line) => ({ orgId, payoutId: id, ...line })));
    await postEntry(tx, {
      orgId,
      kind: JOURNAL_ENTRY_KIND.PAYOUT,
      referenceId: id,
      currency: PAYOUT_CURRENCY,
      postings: payoutPostings(amountMinor),
    });
    await this.audit.record(tx, orgId, {
      actor: { type: AUDIT_ACTOR_TYPE.SYSTEM },
      action: AUDIT_ACTION.PAYOUT_CREATED,
      target: { type: AUDIT_TARGET_TYPE.PAYOUT, id },
      metadata: { amountMinor, currency: PAYOUT_CURRENCY },
    });
  }

  private async payOut({ orgId, payoutId }: PayoutOrder): Promise<void> {
    const answer = await untilDone('transfer', () => this.transfer(orgId, payoutId));
    await untilDone('apply', () => this.apply(orgId, payoutId, answer));
  }

  private async transfer(orgId: string, payoutId: string): Promise<TransferAnswer> {
    const { route } = this.providers;
    if (!route) {
      throw new Error('Payouts need Razorpay, which is not configured');
    }
    const { payout, account, stopped } = await this.tenantDb.withTenant(orgId, async (tx) => ({
      payout: oneRow(await tx.select().from(payouts).where(eq(payouts.id, payoutId))),
      account: oneRow(await tx.select().from(payoutAccounts)),
      stopped: await tx
        .select({ id: events.id })
        .from(payoutLines)
        .innerJoin(events, eq(events.id, payoutLines.eventId))
        .where(
          and(
            eq(payoutLines.payoutId, payoutId),
            gt(payoutLines.amountMinor, 0),
            isNotNull(events.stoppedBecause),
          ),
        )
        .limit(1),
    }));
    // A transfer goes to whichever bank account Razorpay has by now. Waits, and does not give up: an earlier try may have
    // moved the money.
    if (isCooling(account, this.clock.now())) {
      throw new Error(`Payout ${payoutId} waits, because the bank account changed`);
    }
    if (stopped.length > 0) {
      throw new Error(`Payout ${payoutId} waits, because the sales of an event in it are stopped`);
    }
    return route.transfer({
      payoutId,
      accountId: payout.providerAccountId,
      amountMinor: payout.amountMinor,
      currency: payout.currency,
      since: payout.createdAt,
    });
  }

  private apply(orgId: string, payoutId: string, answer: TransferAnswer): Promise<void> {
    const pending = and(eq(payouts.id, payoutId), eq(payouts.status, PAYOUT_STATUS.PENDING));
    return this.tenantDb.withTenant(orgId, async (tx) => {
      switch (answer.outcome) {
        case TRANSFER_OUTCOME.SENT:
          await tx
            .update(payouts)
            .set({ status: PAYOUT_STATUS.SENT, providerTransferId: answer.transferId })
            .where(pending);
          return;
        case TRANSFER_OUTCOME.REFUSED: {
          const [failed] = await tx
            .update(payouts)
            .set({ status: PAYOUT_STATUS.FAILED, failureReason: answer.reason })
            .where(pending)
            .returning();
          if (!failed) {
            return;
          }
          const { amountMinor, currency } = failed;
          // Owed again, so tomorrow's run pays it with whatever else is due
          await postEntry(tx, {
            orgId,
            kind: JOURNAL_ENTRY_KIND.PAYOUT_RETURNED,
            referenceId: payoutId,
            currency,
            postings: payoutReturnedPostings(amountMinor),
          });
          await this.audit.record(tx, orgId, {
            actor: { type: AUDIT_ACTOR_TYPE.SYSTEM },
            action: AUDIT_ACTION.PAYOUT_FAILED,
            target: { type: AUDIT_TARGET_TYPE.PAYOUT, id: payoutId },
            metadata: { amountMinor, currency, reason: answer.reason },
          });
          this.logger.error(`Payout ${payoutId} was refused: ${answer.reason}`);
          return;
        }
      }
    });
  }

  /** Asks whether payouts sent earlier have reached the bank. Razorpay documents no webhook that says so. */
  private async followUp(orgId: string): Promise<void> {
    const { route } = this.providers;
    if (!route) {
      return;
    }
    const sent = await this.tenantDb.withTenant(orgId, (tx) =>
      tx
        .select({ id: payouts.id, transferId: payouts.providerTransferId })
        .from(payouts)
        .where(eq(payouts.status, PAYOUT_STATUS.SENT)),
    );
    for (const { id, transferId } of sent) {
      await this.logFailure(`follow up on payout ${id}`, async () => {
        const bankReference = transferId && (await route.bankReference(transferId));
        if (!bankReference) {
          return;
        }
        await this.tenantDb.withTenant(orgId, (tx) =>
          tx
            .update(payouts)
            .set({ status: PAYOUT_STATUS.PAID, bankReference, paidAt: this.clock.now() })
            .where(and(eq(payouts.id, id), eq(payouts.status, PAYOUT_STATUS.SENT))),
        );
      });
    }
  }
}

const listed = async (tx: Tx): Promise<PayoutsView['payouts']> => {
  const rows = await tx.select().from(payouts).orderBy(desc(payouts.id)).limit(LISTED_PAYOUTS);
  if (rows.length === 0) {
    return [];
  }
  const lines = await tx
    .select({
      payoutId: payoutLines.payoutId,
      id: events.id,
      name: events.name,
      amountMinor: payoutLines.amountMinor,
    })
    .from(payoutLines)
    .innerJoin(events, eq(events.id, payoutLines.eventId))
    .where(
      inArray(
        payoutLines.payoutId,
        rows.map(({ id }) => id),
      ),
    )
    .orderBy(events.startsAt, events.id);
  const linesOf = Map.groupBy(lines, ({ payoutId }) => payoutId);
  return rows.map(({ id, status, amountMinor, currency, bankReference, createdAt, paidAt }) => ({
    id,
    status,
    amountMinor,
    currency,
    bankReference,
    createdAt,
    paidAt,
    events: (linesOf.get(id) ?? []).map(({ payoutId: _payoutId, ...event }) => event),
  }));
};
