import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import {
  type ApiKeyView,
  AUDIT_ACTION,
  AUDIT_TARGET_TYPE,
  type AuditAction,
  type NewApiKey,
  PERMISSION,
} from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import { PRINCIPAL_KIND } from '@/common/constants/principal.js';
import { DB } from '@/common/db/db.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { apikey } from '@/common/db/schema/index.js';
import type { Db } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { ApiKeyVerifier } from '@/modules/auth/services/api-key-verifier.js';
import { AUTH, type Auth } from '@/modules/auth/services/auth.js';
import type { UserPrincipal } from '@/modules/auth/types/services.js';

@Injectable()
export class ApiKeysService {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
    private readonly verifier: ApiKeyVerifier,
  ) {}

  /** Returns the full secret exactly once; only its hash is stored. */
  async create(principal: Principal, name: string): Promise<NewApiKey> {
    const user = this.assertKeyManager(principal);
    const created = await this.auth.api.createApiKey({
      body: { name, organizationId: user.orgId, userId: user.userId },
    });
    await this.recordAudit(user, AUDIT_ACTION.API_KEY_CREATED, created.id, name);
    return {
      id: created.id,
      name: created.name,
      key: created.key,
      start: created.start,
      createdAt: created.createdAt,
    };
  }

  list(principal: Principal): Promise<ApiKeyView[]> {
    assertCan(principal, PERMISSION.API_KEY_MANAGE);
    return this.db
      .select({
        id: apikey.id,
        name: apikey.name,
        start: apikey.start,
        lastRequest: apikey.lastRequest,
        expiresAt: apikey.expiresAt,
        createdAt: apikey.createdAt,
      })
      .from(apikey)
      .where(eq(apikey.referenceId, principal.orgId))
      .orderBy(desc(apikey.createdAt));
  }

  async revoke(principal: Principal, keyId: string, headers: Headers): Promise<void> {
    const user = this.assertKeyManager(principal);
    const key = firstOrNotFound(
      await this.db
        .select({ name: apikey.name })
        .from(apikey)
        .where(and(eq(apikey.id, keyId), eq(apikey.referenceId, user.orgId)))
        .limit(1),
      'API key',
    );

    await this.auth.api.deleteApiKey({ body: { keyId }, headers });
    this.verifier.forgetAll();
    await this.recordAudit(user, AUDIT_ACTION.API_KEY_REVOKED, keyId, key.name);
  }

  private recordAudit(
    user: UserPrincipal,
    action: AuditAction,
    keyId: string,
    name: string | null,
  ): Promise<void> {
    return this.audit.recordForOrg(user.orgId, {
      actor: auditActorFor(user),
      action,
      target: { type: AUDIT_TARGET_TYPE.API_KEY, id: keyId },
      metadata: { name },
    });
  }

  private assertKeyManager(principal: Principal): UserPrincipal {
    assertCan(principal, PERMISSION.API_KEY_MANAGE);
    if (principal.kind !== PRINCIPAL_KIND.USER) {
      throw new ForbiddenException('Only people manage API keys');
    }
    return principal;
  }
}
