import { describe, expect, it } from 'vitest';
import { ORG_ROLES, PERMISSIONS } from '../../constants/access.ts';
import { can, isOrgRole } from '../access.ts';

describe('roles', () => {
  it('gives owners and admins everything', () => {
    for (const permission of PERMISSIONS) expect([can('owner', permission), can('admin', permission)]).toEqual([true, true]);
  });

  it('lets only owners and admins change who has access', () => {
    for (const permission of ['team.manage', 'api_key.manage', 'audit.read', 'organization.update'] as const) {
      expect(ORG_ROLES.filter((role) => can(role, permission))).toEqual(['owner', 'admin']);
    }
  });

  it('keeps money away from those who run events, and events away from those who handle money', () => {
    expect(ORG_ROLES.filter((role) => can(role, 'order.refund'))).toEqual(['owner', 'admin', 'finance', 'support']);
    expect(ORG_ROLES.filter((role) => can(role, 'catalog.write'))).toEqual(['owner', 'admin', 'event_manager']);
  });

  it('shows orders to those who help buyers or count money, and lets only those who run events sell', () => {
    expect(ORG_ROLES.filter((role) => can(role, 'order.read'))).toEqual(['owner', 'admin', 'event_manager', 'finance', 'support']);
    expect(ORG_ROLES.filter((role) => can(role, 'sale.operate'))).toEqual(['owner', 'admin', 'event_manager']);
  });

  it('knows its own roles only: not two at once, and not names every object has', () => {
    expect(isOrgRole('finance')).toBe(true);
    for (const other of ['member', 'admin,finance', 'Owner', '', 'constructor']) expect(isOrgRole(other)).toBe(false);
  });
});
