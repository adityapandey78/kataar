import { Injectable } from '@nestjs/common';
import { auditEvents } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { AuditEventInput } from '@/common/types/audit.js';
import type { Tx } from '@/common/types/db.js';

@Injectable()
export class AuditService {
  constructor(private readonly tenantDb: TenantDb) {}

  /** Records inside the caller's tenant transaction, so the audit row commits or rolls back with the change. */
  async record(tx: Tx, orgId: string, event: AuditEventInput): Promise<void> {
    await tx.insert(auditEvents).values({
      orgId,
      actorType: event.actor.type,
      actorId: event.actor.id ?? null,
      action: event.action,
      targetType: event.target?.type ?? null,
      targetId: event.target?.id ?? null,
      metadata: event.metadata ?? {},
    });
  }

  /** For changes made outside our transactions (e.g. by the auth library). */
  recordForOrg(orgId: string, event: AuditEventInput): Promise<void> {
    return this.tenantDb.withTenant(orgId, (tx) => this.record(tx, orgId, event));
  }
}
