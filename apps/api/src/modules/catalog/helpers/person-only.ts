import { ForbiddenException } from '@nestjs/common';
import { PRINCIPAL_KIND } from '@/common/constants/principal.js';
import type { Principal } from '@/common/types/principal.js';

/** For one call that sends back the money of an event or offers it to every buyer: a key that has leaked must not be able to make it. */
export const assertIsPerson = (principal: Principal, code: string, message: string): void => {
  if (principal.kind === PRINCIPAL_KIND.API_KEY) {
    throw new ForbiddenException({ statusCode: 403, code, message });
  }
};
