/** What someone may do in an organization. A person has exactly one role in each. */
export const ORG_ROLES = [
  'owner',
  'admin',
  'event_manager',
  'finance',
  'support',
  'gate_staff',
] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

/** Every action the API refuses to some members. Reading venues and events is open to the whole team. */
export const PERMISSIONS = [
  // The organization's name.
  'organization.update',
  // Invite, remove, change roles, and see who is on the team.
  'team.manage',
  'api_key.manage',
  // Which addresses hear about bookings.
  'webhook.manage',
  'audit.read',
  // Venues, events and prices.
  'catalog.write',
  // Hold seats and take payment for a buyer.
  'sale.operate',
  // Any buyer's holds and checkouts.
  'order.read',
  'order.refund',
  'payout.read',
  // Which bank account the money goes to.
  'payout_account.manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** The one place that says which role may do what. The API enforces it; screens hide what it refuses. */
export const ROLE_PERMISSIONS: Readonly<Record<OrgRole, readonly Permission[]>> = {
  owner: PERMISSIONS,
  // The same, except that only an owner makes or removes owners, and says where the money goes.
  admin: PERMISSIONS.filter((permission) => permission !== 'payout_account.manage'),
  event_manager: ['catalog.write', 'sale.operate', 'order.read'],
  finance: ['order.read', 'order.refund', 'payout.read'],
  support: ['order.read', 'order.refund'],
  gate_staff: [],
};
