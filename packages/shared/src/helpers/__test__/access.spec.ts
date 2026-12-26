import { describe, expect, it } from 'vitest';
import { ORG_ROLES, PERMISSIONS } from '../../constants/access.ts';
import { roleHasPermission, isOrgRole } from '../access.ts';

describe('roles', () => {
  it('gives owners everything, and admins all but the say over where the money goes', () => {
    expect(PERMISSIONS.filter((permission) => !roleHasPermission('owner', permission))).toEqual([]);
    expect(PERMISSIONS.filter((permission) => !roleHasPermission('admin', permission))).toEqual([
      'payout_account.manage',
    ]);
  });

  it('lets only owners and admins change who has access', () => {
    for (const permission of [
      'team.manage',
      'api_key.manage',
      'webhook.manage',
      'audit.read',
      'organization.update',
    ] as const) {
      expect(ORG_ROLES.filter((role) => roleHasPermission(role, permission))).toEqual([
        'owner',
        'admin',
      ]);
    }
  });

  it('keeps money away from those who run events, and events away from those who handle money', () => {
    expect(ORG_ROLES.filter((role) => roleHasPermission(role, 'order.refund'))).toEqual([
      'owner',
      'admin',
      'finance',
      'support',
    ]);
    expect(ORG_ROLES.filter((role) => roleHasPermission(role, 'catalog.write'))).toEqual([
      'owner',
      'admin',
      'event_manager',
    ]);
  });

  it('shows orders to those who help buyers or count money, and lets only those who run events sell', () => {
    expect(ORG_ROLES.filter((role) => roleHasPermission(role, 'order.read'))).toEqual([
      'owner',
      'admin',
      'event_manager',
      'finance',
      'support',
    ]);
    expect(ORG_ROLES.filter((role) => roleHasPermission(role, 'sale.operate'))).toEqual([
      'owner',
      'admin',
      'event_manager',
    ]);
  });

  it('knows its own roles only: not two at once, and not names every object has', () => {
    expect(isOrgRole('finance')).toBe(true);
    for (const other of ['member', 'admin,finance', 'Owner', '', 'constructor']) {
      expect(isOrgRole(other)).toBe(false);
    }
  });
});
