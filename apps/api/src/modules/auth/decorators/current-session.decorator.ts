import {
  createParamDecorator,
  type ExecutionContext,
  InternalServerErrorException,
} from '@nestjs/common';
import type { AuthedRequest, SignedIn } from '@/common/types/principal.js';

/** Use only on routes guarded by SessionGuard. */
export const CurrentSession = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): SignedIn => {
    const signedIn = ctx.switchToHttp().getRequest<AuthedRequest>().signedIn;
    if (!signedIn) {
      throw new InternalServerErrorException('Route is missing SessionGuard');
    }
    return signedIn;
  },
);
