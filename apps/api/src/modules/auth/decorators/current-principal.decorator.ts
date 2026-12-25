import {
  createParamDecorator,
  type ExecutionContext,
  InternalServerErrorException,
} from '@nestjs/common';
import type { AuthedRequest, Principal } from '@/common/types/principal.js';

/** The caller resolved by PrincipalGuard. Use only on routes guarded by it. */
export const CurrentPrincipal = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): Principal => {
    const principal = ctx.switchToHttp().getRequest<AuthedRequest>().principal;
    if (!principal) {
      throw new InternalServerErrorException('Route is missing PrincipalGuard');
    }
    return principal;
  },
);
