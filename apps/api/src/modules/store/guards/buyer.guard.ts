import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { fromNodeHeaders } from 'better-auth/node';
import { PRINCIPAL_KIND } from '@/common/constants/principal.js';
import type { AuthedRequest, Buyer } from '@/common/types/principal.js';
import { AUTH, type Auth } from '@/modules/auth/services/auth.js';
import { StoreService } from '@/modules/store/services/store.service.js';

/** Whatever role they have in that organization, here they act only for themselves. */
@Injectable()
export class BuyerGuard implements CanActivate {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    private readonly stores: StoreService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const session = await this.auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session) {
      throw new UnauthorizedException('Sign in to buy tickets');
    }
    const store = await this.stores.find((req.params as { store: string }).store);
    req.principal = { kind: PRINCIPAL_KIND.BUYER, userId: session.user.id, orgId: store.orgId };
    return true;
  }
}

/** Use only on routes guarded by `BuyerGuard`. */
export const CurrentBuyer = createParamDecorator((_data: unknown, ctx: ExecutionContext): Buyer => {
  const principal = ctx.switchToHttp().getRequest<AuthedRequest>().principal;
  if (principal?.kind !== PRINCIPAL_KIND.BUYER) {
    throw new InternalServerErrorException('Route is missing BuyerGuard');
  }
  return principal;
});
