import { valuesOf } from '../helpers/values-of.ts';
import type { ValueOf } from '../types/helpers.ts';

/** What someone may do in an organization. A person has exactly one role in each. */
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

/** Every action the API refuses to some members. Reading venues and events is open to the whole team. */
export const PERMISSION = {
  // The organization's name.
  ORGANIZATION_UPDATE: 'organization.update',
  // Invite, remove, change roles, and see who is on the team.
  TEAM_MANAGE: 'team.manage',
  API_KEY_MANAGE: 'api_key.manage',
  // Which addresses hear about bookings.
  WEBHOOK_MANAGE: 'webhook.manage',
  AUDIT_READ: 'audit.read',
  // Venues, events and prices.
  CATALOG_WRITE: 'catalog.write',
  // Hold seats and take payment for a buyer.
  SALE_OPERATE: 'sale.operate',
  // Any buyer's holds and checkouts.
  ORDER_READ: 'order.read',
  ORDER_REFUND: 'order.refund',
  PAYOUT_READ: 'payout.read',
  // Which bank account the money goes to.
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
