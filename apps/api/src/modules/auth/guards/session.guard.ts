import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { fromNodeHeaders } from 'better-auth/node';
import type { AuthedRequest } from '@/common/types/principal.js';
import { AUTH, type Auth } from '@/modules/auth/services/auth.js';

/** Routes that act for an organization use PrincipalGuard. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(@Inject(AUTH) private readonly auth: Auth) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const session = await this.auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session) {
      throw new UnauthorizedException('You are not signed in. Sign in to go on.');
    }
    const { id: userId, name, email } = session.user;
    req.signedIn = {
      userId,
      name,
      email,
      activeOrgId: session.session.activeOrganizationId ?? null,
    };
    return true;
  }
}
