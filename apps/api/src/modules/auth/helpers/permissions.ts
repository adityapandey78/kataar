import { ForbiddenException } from '@nestjs/common';
import { can, type Permission } from '@kataar/shared';
import type { Principal } from '@/common/types/principal.js';

/** For people: a leaked API key must not be able to make itself permanent, send the money elsewhere, or read who is on the team. */
const NOT_FOR_API_KEYS: ReadonlySet<Permission> = new Set(['organization.update', 'team.manage', 'api_key.manage', 'webhook.manage', 'audit.read', 'payout_account.manage']);

/** Refuses a caller who may not do this for their organization. Which role may do what is in `@kataar/shared`. */
export function assertCan(principal: Principal, permission: Permission): void {
  if (!isAllowed(principal, permission)) throw new ForbiddenException(`You do not have the ${permission} permission in this organization`);
}

/**
 * Whose purchases this caller may act on: a buyer only their own (their user id), staff with the permission every one
 * (null). Anyone else is refused.
 */
export function buyerScope(principal: Principal, permission: Permission): string | null {
  if (principal.kind === 'buyer') return principal.userId;
  assertCan(principal, permission);
  return null;
}

/** For answers that leave something out instead of refusing. */
export function isAllowed(principal: Principal, permission: Permission): boolean {
  switch (principal.kind) {
    case 'user':
      return can(principal.role, permission);
    case 'api_key':
      // ponytail: every key may do all the rest; add scoped keys (read-only, per event) when an organizer needs to
      // hand one to a third party.
      return !NOT_FOR_API_KEYS.has(permission);
    case 'buyer':
      return false;
  }
}
