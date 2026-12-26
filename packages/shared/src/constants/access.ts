import { valuesOf } from '../helpers/values-of.ts';
import type { ValueOf } from '../types/helpers.ts';

export const ORG_ROLE = {
  OWNER: 'owner',
  ADMIN: 'admin',
  EVENT_MANAGER: 'event_manager',
  FINANCE: 'finance',
  SUPPORT: 'support',
  GATE_STAFF: 'gate_staff',
} as const;
export type OrgRole = ValueOf<typeof ORG_ROLE>;
export const ORG_ROLES = valuesOf(ORG_ROLE);

/** Reading venues and events is open to the whole team. */
export const PERMISSION = {
  ORGANIZATION_UPDATE: 'organization.update',
  TEAM_MANAGE: 'team.manage',
  API_KEY_MANAGE: 'api_key.manage',
  WEBHOOK_MANAGE: 'webhook.manage',
  AUDIT_READ: 'audit.read',
  CATALOG_WRITE: 'catalog.write',
  SALE_OPERATE: 'sale.operate',
  ORDER_READ: 'order.read',
  ORDER_REFUND: 'order.refund',
  PAYOUT_READ: 'payout.read',
  PAYOUT_ACCOUNT_MANAGE: 'payout_account.manage',
} as const;
export type Permission = ValueOf<typeof PERMISSION>;
export const PERMISSIONS = valuesOf(PERMISSION);

/** The one place that says which role may do what. The API enforces it; screens hide what it refuses. */
export const ROLE_PERMISSIONS: Readonly<Record<OrgRole, readonly Permission[]>> = {
  [ORG_ROLE.OWNER]: PERMISSIONS,
  // The same, except that only an owner makes or removes owners, and says where the money goes.
  [ORG_ROLE.ADMIN]: PERMISSIONS.filter(
    (permission) => permission !== PERMISSION.PAYOUT_ACCOUNT_MANAGE,
  ),
  [ORG_ROLE.EVENT_MANAGER]: [
    PERMISSION.CATALOG_WRITE,
    PERMISSION.SALE_OPERATE,
    PERMISSION.ORDER_READ,
  ],
  [ORG_ROLE.FINANCE]: [PERMISSION.ORDER_READ, PERMISSION.ORDER_REFUND, PERMISSION.PAYOUT_READ],
  [ORG_ROLE.SUPPORT]: [PERMISSION.ORDER_READ, PERMISSION.ORDER_REFUND],
  [ORG_ROLE.GATE_STAFF]: [],
};
