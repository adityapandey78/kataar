import { Inject, Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { AUDIT_ACTION, AUDIT_ACTOR_TYPE, AUDIT_TARGET_TYPE, CHECK_ERROR } from '@kataar/shared';
import { AuditService } from '@/common/audit/audit.service.js';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { MAIL_KIND } from '@/common/constants/mails.js';
import { ORGANIZER_CHECK_STATE } from '@/common/constants/trust.js';
import type { Tx } from '@/common/db/db.js';
import { organizerChecks, organizerProfiles } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { DomainError } from '@/common/errors/domain-error.js';
import { queueMail } from '@/common/mail/queue-mail.js';

export type Decision =
  | { state: typeof ORGANIZER_CHECK_STATE.APPROVED }
  | { state: typeof ORGANIZER_CHECK_STATE.NOT_YET; reason: string };

/** Kataar's one yes for each organizer. Until then they sell by their link, and Explore does not show them. */
@Injectable()
export class ChecksService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** For an event that wants to be on Explore. Only the first one of an organizer asks. */
  async ask(tx: Tx, orgId: string, eventId: string): Promise<void> {
    const now = this.clock.now();
    const [asked] = await tx
      .insert(organizerChecks)
      .values({ orgId, askedAt: now })
      .onConflictDoNothing()
      .returning();
    if (asked) {
      await queueMail(
        tx,
        now,
        { kind: MAIL_KIND.STORE_CHECKING, orgId, eventId },
        { kind: MAIL_KIND.KATAAR_STORE_WAITING, orgId, eventId },
      );
    }
  }

  /** Said again, it changes nothing and nobody hears of it twice. */
  decide(orgId: string, decision: Decision): Promise<void> {
    const now = this.clock.now();
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const reason = decision.state === ORGANIZER_CHECK_STATE.NOT_YET ? decision.reason : null;
      const [before] = await tx.select().from(organizerChecks).for('update');
      if (before?.state === decision.state && before.reason === reason) {
        return;
      }
      if (
        decision.state === ORGANIZER_CHECK_STATE.APPROVED &&
        (await tx.$count(organizerProfiles)) === 0
      ) {
        throw new DomainError(
          CHECK_ERROR.NO_PROFILE,
          'This organizer has not said who they are, and buyers have to be told. Ask them to fill in "Who sells" in their settings first.',
        );
      }
      const decided = { state: decision.state, reason, decidedAt: now };
      await tx
        .insert(organizerChecks)
        .values({ orgId, askedAt: now, ...decided })
        .onConflictDoUpdate({ target: organizerChecks.orgId, set: decided });
      await this.audit.record(tx, orgId, {
        actor: { type: AUDIT_ACTOR_TYPE.SYSTEM },
        action:
          decision.state === ORGANIZER_CHECK_STATE.APPROVED
            ? AUDIT_ACTION.ORGANIZATION_CHECKED
            : AUDIT_ACTION.ORGANIZATION_CHECK_OPEN,
        target: { type: AUDIT_TARGET_TYPE.ORGANIZATION, id: orgId },
        ...(reason !== null && { metadata: { reason } }),
      });
      await queueMail(tx, now, {
        kind:
          decision.state === ORGANIZER_CHECK_STATE.APPROVED
            ? MAIL_KIND.STORE_APPROVED
            : MAIL_KIND.STORE_NOT_YET,
        orgId,
      });
    });
  }

  /** Who waits for an answer, the longest first. */
  waiting(): Promise<{ orgId: string; askedAt: Date }[]> {
    return this.tenantDb.asOperator((tx) =>
      tx
        .select({ orgId: organizerChecks.orgId, askedAt: organizerChecks.askedAt })
        .from(organizerChecks)
        .where(eq(organizerChecks.state, ORGANIZER_CHECK_STATE.WAITING))
        .orderBy(asc(organizerChecks.askedAt)),
    );
  }
}
