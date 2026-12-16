import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DB, type Db } from '../../common/db/db.js';
import { member } from '../../common/db/schema/index.js';
import type { AuthedRequest, Principal } from '../../common/types/principal.js';
import { API_KEY_PREFIX, AUTH, type Auth } from './auth.js';
import { toHeaders } from './fastify-bridge.js';

/**
 * Resolves the caller to an organization: either an org API key (`Authorization: Bearer kt_...`)
 * or a signed-in user acting in their active organization.
 */
@Injectable()
export class PrincipalGuard implements CanActivate {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(DB) private readonly db: Db,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    req.principal = await this.resolve(req);
    return true;
  }

  private async resolve(req: AuthedRequest): Promise<Principal> {
    const bearer = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    if (bearer?.startsWith(API_KEY_PREFIX)) {
      const result = await this.auth.api.verifyApiKey({ body: { key: bearer } });
      if (!result.valid || !result.key) throw new UnauthorizedException('Invalid API key');
      return { kind: 'api_key', keyId: result.key.id, orgId: result.key.referenceId };
    }

    const session = await this.auth.api.getSession({ headers: toHeaders(req.headers) });
    if (!session) throw new UnauthorizedException();
    const orgId = session.session.activeOrganizationId;
    if (!orgId) throw new ForbiddenException('Select an active organization first');

    const [membership] = await this.db
      .select({ role: member.role })
      .from(member)
      .where(and(eq(member.organizationId, orgId), eq(member.userId, session.user.id)))
      .limit(1);
    if (!membership) throw new ForbiddenException('Not a member of the active organization');

    return { kind: 'user', userId: session.user.id, orgId, role: membership.role };
  }
}
