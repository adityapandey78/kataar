import { ForbiddenException } from '@nestjs/common';
import { roleHasPermission, type Permission, PERMISSION } from '@kataar/shared';
import { PRINCIPAL_KIND } from '@/common/constants/principal.js';
import type { Principal } from '@/common/types/principal.js';

/** For people: a leaked API key must not be able to make itself permanent, send the money elsewhere, or read who is on the team. */
const NOT_FOR_API_KEYS: ReadonlySet<Permission> = new Set([
  PERMISSION.ORGANIZATION_UPDATE,
  PERMISSION.TEAM_MANAGE,
  PERMISSION.API_KEY_MANAGE,
  PERMISSION.WEBHOOK_MANAGE,
  PERMISSION.AUDIT_READ,
  PERMISSION.PAYOUT_ACCOUNT_MANAGE,
]);

/** Refuses a caller who may not do this for their organization. Which role may do what is in `@kataar/shared`. */
export const assertCan = (principal: Principal, permission: Permission): void => {
  if (isAllowed(principal, permission)) {
    return;
  }
  const message =
    principal.kind === PRINCIPAL_KIND.API_KEY
      ? 'An API key cannot do this. Someone on the team has to sign in and do it.'
      : 'Your role cannot do this, so nothing was changed. An owner or admin can change your role.';
  throw new ForbiddenException({ statusCode: 403, message, details: { permission } });
};

/**
 * Whose purchases this caller may act on: a buyer only their own (their user id), staff with the permission every one
 * (null). Anyone else is refused.
 */
export const buyerScope = (principal: Principal, permission: Permission): string | null => {
  if (principal.kind === PRINCIPAL_KIND.BUYER) {
    return principal.userId;
  }
  assertCan(principal, permission);
  return null;
};

/** For answers that leave something out instead of refusing. */
export const isAllowed = (principal: Principal, permission: Permission): boolean => {
  switch (principal.kind) {
    case PRINCIPAL_KIND.USER:
      return roleHasPermission(principal.role, permission);
    case PRINCIPAL_KIND.API_KEY:
      // ponytail: every key may do all the rest; add scoped keys (read-only, per event) when an organizer needs to
      // hand one to a third party.
      return !NOT_FOR_API_KEYS.has(permission);
    case PRINCIPAL_KIND.BUYER:
      return false;
  }
};
