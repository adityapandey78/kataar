import { Inject, Injectable } from '@nestjs/common';
import type { OrganizerProfile } from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { organizerProfiles, profileFields } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { queueMail } from '@/common/mail/queue-mail.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';

/** Who sells. Buyers read it on every event. */
@Injectable()
export class OrganizerProfileService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async get(orgId: string): Promise<{ profile: OrganizerProfile | null }> {
    const [profile] = await this.tenantDb.withTenant(orgId, (tx) =>
      tx.select(profileFields).from(organizerProfiles),
    );
    return { profile: profile ?? null };
  }

  save(
    principal: Principal,
    { legalName, address, email, phone, gstin }: OrganizerProfile,
  ): Promise<{ profile: OrganizerProfile }> {
    assertCan(principal, 'organization.update');
    const { orgId } = principal;
    const profile = { legalName, address, email, phone, gstin };
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const [before] = await tx.select(profileFields).from(organizerProfiles).for('update');
      const row = { ...profile, updatedAt: this.clock.now() };
      await tx
        .insert(organizerProfiles)
        .values({ orgId, ...row })
        .onConflictDoUpdate({ target: organizerProfiles.orgId, set: row });
      // Somebody may have bought from whoever it was before
      await this.audit.record(tx, orgId, {
        actor: auditActorFor(principal),
        action: 'organization.profile_changed',
        target: { type: 'organization', id: orgId },
        metadata: { before: before ?? null },
      });
      if (before && (before.legalName !== legalName || before.phone !== phone)) {
        await queueMail(tx, row.updatedAt, { kind: 'kataar.store_changed', orgId });
      }
      return { profile };
    });
  }
}
