import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import {
  AUDIT_ACTION,
  AUDIT_TARGET_TYPE,
  type AuditAction,
  ORG_ROLE,
  PAYOUT_ACCOUNT_ERROR,
  type PayoutAccount,
  PAYOUTS_ERROR,
  PERMISSION,
} from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import { CLOCK } from '@/common/clock/clock.js';
import { member, organization, payoutAccounts, user } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { describeError } from '@/common/errors/describe-error.js';
import { ConflictError, DomainError, UpstreamError } from '@/common/errors/domain-error.js';
import { MailService } from '@/common/mail/mail.service.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { PaymentProviderError } from '@/modules/payments/providers/payment-provider.js';
import type { RazorpayRoute } from '@/modules/payments/providers/razorpay-route.js';
import { PaymentProviders } from '@/modules/payments/services/payment-providers.js';
import type { BankAccount, NewLinkedAccount } from '@/modules/payments/types/providers.js';

/** Where an organization is paid. Full bank details and the PAN pass through to Razorpay, and are never stored or logged. */
@Injectable()
export class PayoutAccountsService {
  private readonly logger = new Logger(PayoutAccountsService.name);

  constructor(
    private readonly tenantDb: TenantDb,
    private readonly providers: PaymentProviders,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async create(principal: Principal, details: Omit<NewLinkedAccount, 'reference'>): Promise<void> {
    assertCan(principal, PERMISSION.PAYOUT_ACCOUNT_MANAGE);
    const { orgId } = principal;
    if (await this.tenantDb.withTenant(orgId, findAccount)) {
      throw accountExistsError();
    }
    const { accountId, productId, status } = await this.askRazorpay((route) =>
      route.createAccount({ ...details, reference: orgId }),
    );
    await this.tenantDb.withTenant(orgId, async (tx) => {
      const created = await tx
        .insert(payoutAccounts)
        .values({
          orgId,
          providerAccountId: accountId,
          providerProductId: productId,
          status,
          ...this.toStoredBank(details),
        })
        .onConflictDoNothing()
        .returning({ orgId: payoutAccounts.orgId });
      if (created.length === 0) {
        throw accountExistsError();
      }
      await this.recordChange(tx, principal, AUDIT_ACTION.PAYOUT_ACCOUNT_CREATED, details);
    });
    await this.mailOwners(orgId, details);
  }

  async changeBank(principal: Principal, bank: BankAccount): Promise<void> {
    assertCan(principal, PERMISSION.PAYOUT_ACCOUNT_MANAGE);
    const { orgId } = principal;
    const account = await this.tenantDb.withTenant(orgId, findAccount);
    if (!account) {
      throw new ConflictError(
        PAYOUT_ACCOUNT_ERROR.MISSING,
        'There is no bank account yet. Add one first.',
      );
    }
    // First stop paying, write down who asked and tell the owners: Razorpay can take the new account and its answer get lost.
    await this.tenantDb.withTenant(orgId, async (tx) => {
      await tx
        .update(payoutAccounts)
        .set({ changedAt: this.clock.now() })
        .where(eq(payoutAccounts.orgId, orgId));
      await this.recordChange(tx, principal, AUDIT_ACTION.PAYOUT_ACCOUNT_CHANGE_REQUESTED, bank);
    });
    await this.mailOwners(orgId, bank);
    const status = await this.askRazorpay((route) =>
      route.changeBank(
        { accountId: account.providerAccountId, productId: account.providerProductId },
        bank,
      ),
    );
    await this.tenantDb.withTenant(orgId, async (tx) => {
      await tx
        .update(payoutAccounts)
        .set({ status, ...this.toStoredBank(bank) })
        .where(eq(payoutAccounts.orgId, orgId));
      await this.recordChange(tx, principal, AUDIT_ACTION.PAYOUT_ACCOUNT_CHANGED, bank);
    });
  }

  async loadAccount(tx: Tx): Promise<PayoutAccount | null> {
    const account = await findAccount(tx);
    if (!account) {
      return null;
    }
    const { status, holderName, accountLast4, changedAt } = account;
    return { status, holderName, accountLast4, changedAt };
  }

  /** Asks Razorpay whether it would pay the account now. It can also stop paying one that was fine. */
  async refreshStatus(orgId: string): Promise<void> {
    const { razorpayRoute: route } = this.providers;
    const account = await this.tenantDb.withTenant(orgId, findAccount);
    if (!route || !account) {
      return;
    }
    const status = await route.accountStatus({
      accountId: account.providerAccountId,
      productId: account.providerProductId,
    });
    await this.tenantDb.withTenant(orgId, (tx) =>
      tx.update(payoutAccounts).set({ status }).where(eq(payoutAccounts.orgId, orgId)),
    );
  }

  private toStoredBank(bank: BankAccount) {
    return { ...toPublicBank(bank), changedAt: this.clock.now() };
  }

  private async askRazorpay<T>(call: (route: RazorpayRoute) => Promise<T>): Promise<T> {
    const { razorpayRoute: route } = this.providers;
    if (!route) {
      throw new DomainError(
        PAYOUTS_ERROR.UNAVAILABLE,
        'Payouts are not switched on yet. Your money is counted, and stays yours.',
      );
    }
    try {
      return await call(route);
    } catch (error) {
      if (!(error instanceof PaymentProviderError)) {
        throw error;
      }
      if (error.retryable) {
        throw new UpstreamError(
          PAYOUTS_ERROR.PROVIDER_UNAVAILABLE,
          'Razorpay is not answering right now. Try again in a moment.',
        );
      }
      const reason = error.reason?.replace(/\.$/, '');
      throw new DomainError(
        PAYOUT_ACCOUNT_ERROR.REFUSED,
        `Razorpay did not accept these details: ${reason ?? 'it gave no reason'}. Check them and send them again.`,
        { reason },
      );
    }
  }

  private recordChange(
    tx: Tx,
    principal: Principal,
    action: AuditAction,
    bank: BankAccount,
  ): Promise<void> {
    return this.audit.record(tx, principal.orgId, {
      actor: auditActorFor(principal),
      action,
      target: { type: AUDIT_TARGET_TYPE.PAYOUT_ACCOUNT, id: principal.orgId },
      metadata: toPublicBank(bank),
    });
  }

  /** So that an owner whose login was stolen finds out before the next payout. */
  private async mailOwners(orgId: string, bank: BankAccount): Promise<void> {
    const { accountLast4 } = toPublicBank(bank);
    const owners = await this.tenantDb.withTenant(orgId, (tx) =>
      tx
        .select({ email: user.email, organization: organization.name })
        .from(member)
        .innerJoin(user, eq(user.id, member.userId))
        .innerJoin(organization, eq(organization.id, member.organizationId))
        .where(and(eq(member.organizationId, orgId), eq(member.role, ORG_ROLE.OWNER))),
    );
    for (const owner of owners) {
      try {
        await this.mail.send({
          to: owner.email,
          subject: `New bank account for ${owner.organization}`,
          text: [
            `An owner asked for the payouts of ${owner.organization} to go to the bank account ending in ${accountLast4}.`,
            'Nothing is paid out for 24 hours after this change.',
            'If this was not you or another owner, sign in now, change the bank details back, and change your password.',
          ].join('\n\n'),
        });
      } catch (error) {
        // The change goes on whether or not the mail server works, and the audit log has it.
        this.logger.error(
          `Could not mail an owner of ${orgId} about their payout account: ${describeError(error)}`,
        );
      }
    }
  }
}

const findAccount = async (tx: Tx) => {
  // Row-level security leaves the organization's own, of which there is at most one.
  const [account] = await tx.select().from(payoutAccounts);
  return account;
};

/** All that we keep of a bank account. */
const toPublicBank = ({ holderName, accountNumber }: BankAccount) => ({
  holderName,
  accountLast4: accountNumber.slice(-4),
});

const accountExistsError = () =>
  new ConflictError(
    PAYOUT_ACCOUNT_ERROR.EXISTS,
    'There is a bank account already. Open Payouts to change it.',
  );
