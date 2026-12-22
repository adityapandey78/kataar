import { ForbiddenException } from '@nestjs/common';
import type { Principal } from '../../../common/types/principal.js';

/** Organization roles that may change settings, API keys, the catalog and inventory. */
export const MANAGER_ROLES = new Set(['owner', 'admin']);

/** Venues, events and holds change only through owners, admins or the organization's own API keys. Members only read. */
export function assertManager(principal: Principal): void {
  switch (principal.kind) {
    case 'api_key':
      // ponytail: every org API key has full rights; add scoped keys (read-only, per-event) when an organizer
      // needs to hand a key to a third party.
      return;
    case 'user':
      if (MANAGER_ROLES.has(principal.role)) return;
      throw new ForbiddenException('Only owners, admins and API keys can make this change');
    case 'buyer':
      throw new ForbiddenException('Buyers cannot act for the organization');
  }
}

/**
 * Whose purchases this caller may act on: a buyer only their own (their user id), a manager every one (null).
 * Anyone else is refused.
 */
export function buyerScope(principal: Principal): string | null {
  if (principal.kind === 'buyer') return principal.userId;
  assertManager(principal);
  return null;
}
