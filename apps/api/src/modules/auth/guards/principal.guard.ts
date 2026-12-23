import { fromNodeHeaders } from 'better-auth/node';
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { isOrgRole } from '@kataar/shared';
import { DB, type Db } from '@/common/db/db.js';
import { member } from '@/common/db/schema/index.js';
import type { AuthedRequest, Principal } from '@/common/types/principal.js';
import { ApiKeyVerifier } from '@/modules/auth/services/api-key-verifier.js';
import { API_KEY_PREFIX, AUTH, type Auth } from '@/modules/auth/services/auth.js';

/**
 * Resolves the caller to an organization: either an org API key (`Authorization: Bearer kt_...`)
 * or a signed-in user acting in their active organization.
 */
@Injectable()
export class PrincipalGuard implements CanActivate {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(DB) private readonly db: Db,
    private readonly apiKeys: ApiKeyVerifier,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    req.principal = await this.resolve(req);
    return true;
  }

  private async resolve(req: AuthedRequest): Promise<Principal> {
    const bearer = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    if (bearer?.startsWith(API_KEY_PREFIX)) {
      const key = await this.apiKeys.verify(bearer);
      if (!key) throw new UnauthorizedException('Invalid API key');
      return { kind: 'api_key', ...key };
    }

    const session = await this.auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session) throw new UnauthorizedException('You are not signed in. Sign in, or send an API key.');
    const orgId = session.session.activeOrganizationId;
    if (!orgId) throw new ForbiddenException('Choose an organization first.');

    const [membership] = await this.db
      .select({ role: member.role })
      .from(member)
      .where(and(eq(member.organizationId, orgId), eq(member.userId, session.user.id)))
      .limit(1);
    if (!membership) throw new ForbiddenException(`You are no longer on this team${req.method === 'GET' ? '' : ', so this was not saved'}.`);
    if (!isOrgRole(membership.role)) throw new ForbiddenException('Your role no longer exists. Ask an owner for a new one.');

    return { kind: 'user', userId: session.user.id, orgId, role: membership.role };
  }
}
