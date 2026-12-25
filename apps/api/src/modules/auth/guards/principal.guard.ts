import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { fromNodeHeaders } from 'better-auth/node';
import { and, eq } from 'drizzle-orm';
import type { FastifyReply } from 'fastify';
import type { Redis } from 'ioredis';
import { HTTP_METHOD, isOrgRole } from '@kataar/shared';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { PRINCIPAL_KIND } from '@/common/constants/principal.js';
import { DB } from '@/common/db/db.js';
import { member } from '@/common/db/schema/index.js';
import { countRequest, tooManyRequests } from '@/common/http/rate-limit.js';
import type { Db } from '@/common/types/db.js';
import type { AuthedRequest, Principal } from '@/common/types/principal.js';
import { ENV, type Env } from '@/config/env.js';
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
    @Inject(VALKEY) private readonly valkey: Redis,
    @Inject(ENV) private readonly env: Env,
    private readonly apiKeys: ApiKeyVerifier,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    req.principal = await this.resolve(req);
    if (req.principal.kind === PRINCIPAL_KIND.API_KEY) {
      await this.limitRequests(req.principal.keyId, ctx.switchToHttp().getResponse<FastifyReply>());
    }
    return true;
  }

  /**
   * One allowance per key, from however many addresses it is used. Only a key we know is counted, so guessing keys fills
   * no memory. Guards come before idempotency and the handler, so a refusal does no work there and is never stored as
   * the answer to a request that is sent again later.
   */
  private async limitRequests(keyId: string, reply: FastifyReply): Promise<void> {
    const wait = await countRequest(
      this.valkey,
      `ratelimit:key:${keyId}`,
      this.env.RATE_LIMIT_PER_MINUTE,
    );
    if (wait === 0) {
      return;
    }
    reply.header('retry-after', String(wait));
    throw new HttpException(
      tooManyRequests(
        'Too many requests came with this API key. Every server that uses it counts. Wait a minute, then try again.',
      ),
      429,
    );
  }

  private async resolve(req: AuthedRequest): Promise<Principal> {
    const bearer = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    return bearer?.startsWith(API_KEY_PREFIX) ? this.resolveApiKey(bearer) : this.resolveUser(req);
  }

  private async resolveApiKey(rawKey: string): Promise<Principal> {
    const key = await this.apiKeys.verify(rawKey);
    if (!key) {
      throw new UnauthorizedException('Invalid API key');
    }
    return { kind: PRINCIPAL_KIND.API_KEY, ...key };
  }

  private async resolveUser(req: AuthedRequest): Promise<Principal> {
    const session = await this.auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session) {
      throw new UnauthorizedException('You are not signed in. Sign in, or send an API key.');
    }
    const orgId = session.session.activeOrganizationId;
    if (!orgId) {
      throw new ForbiddenException('Choose an organization first.');
    }

    const [membership] = await this.db
      .select({ role: member.role })
      .from(member)
      .where(and(eq(member.organizationId, orgId), eq(member.userId, session.user.id)))
      .limit(1);
    if (!membership) {
      const consequence = req.method === HTTP_METHOD.GET ? '' : ', so this was not saved';
      throw new ForbiddenException(`You are no longer on this team${consequence}.`);
    }
    if (!isOrgRole(membership.role)) {
      throw new ForbiddenException('Your role no longer exists. Ask an owner for a new one.');
    }
    return { kind: PRINCIPAL_KIND.USER, userId: session.user.id, orgId, role: membership.role };
  }
}
