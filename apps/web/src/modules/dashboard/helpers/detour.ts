import { ROUTE } from '@/common/constants/routes';
import { loginPath } from '@/common/helpers/sign-in-path';
import type { Account } from '@/common/types/services';

/** Null account: signed out. Undefined: not known yet. */
export const getDetour = (account: Account | null | undefined, pathname: string): string | null => {
  if (account === null) {
    return loginPath(pathname);
  }
  return account?.organizations.length === 0 ? ROUTE.WELCOME : null;
};
