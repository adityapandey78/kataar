import { Inject, Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { AuditService } from '@/common/audit/audit.service.js';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import type { Tx } from '@/common/db/db.js';
import { organizerChecks, organizerProfiles } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { DomainError } from '@/common/errors/domain-error.js';
import { queueMail } from '@/common/mail/queue-mail.js';

export type Decision = { state: 'approved' } | { state: 'not_yet'; reason: string };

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
        { kind: 'store.checking', orgId, eventId },
        { kind: 'kataar.store_waiting', orgId, eventId },
      );
    }
  }

  /** Said again, it changes nothing and nobody hears of it twice. */
  decide(orgId: string, decision: Decision): Promise<void> {
    const now = this.clock.now();
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const reason = decision.state === 'not_yet' ? decision.reason : null;
      const [before] = await tx.select().from(organizerChecks).for('update');
      if (before?.state === decision.state && before.reason === reason) {
        return;
      }
      if (decision.state === 'approved' && (await tx.$count(organizerProfiles)) === 0) {
        throw new DomainError(
          'check.no_profile',
          'This organizer has not said who they are, and buyers have to be told. Ask them to fill in "Who sells" in their settings first.',
        );
      }
      const decided = { state: decision.state, reason, decidedAt: now };
      await tx
        .insert(organizerChecks)
        .values({ orgId, askedAt: now, ...decided })
        .onConflictDoUpdate({ target: organizerChecks.orgId, set: decided });
      await this.audit.record(tx, orgId, {
        actor: { type: 'system' },
        action: decision.state === 'approved' ? 'organization.checked' : 'organization.check_open',
        target: { type: 'organization', id: orgId },
        ...(reason !== null && { metadata: { reason } }),
      });
      await queueMail(tx, now, {
        kind: decision.state === 'approved' ? 'store.approved' : 'store.not_yet',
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
        .where(eq(organizerChecks.state, 'waiting'))
        .orderBy(asc(organizerChecks.askedAt)),
    );
  }
}
