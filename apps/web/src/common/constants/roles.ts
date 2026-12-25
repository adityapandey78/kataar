import { ORG_ROLE, type OrgRole } from '@kataar/shared';

/** How roles are named and explained to people. What they may do is decided in `@kataar/shared`. */
export const ROLES: Readonly<Record<OrgRole, { name: string; summary: string }>> = {
  [ORG_ROLE.OWNER]: { name: 'Owner', summary: 'Everything, including who else is an owner.' },
  [ORG_ROLE.ADMIN]: {
    name: 'Admin',
    summary: 'Everything except changing owners and the bank account.',
  },
  [ORG_ROLE.EVENT_MANAGER]: {
    name: 'Event manager',
    summary: 'Sets up venues and events, and sells at the box office.',
  },
  [ORG_ROLE.FINANCE]: { name: 'Finance', summary: 'Sees orders and payouts, and gives refunds.' },
  [ORG_ROLE.SUPPORT]: {
    name: 'Support',
    summary: 'Helps buyers: sees their orders and gives refunds.',
  },
  [ORG_ROLE.GATE_STAFF]: {
    name: 'Gate staff',
    summary: 'Sees venues and events, and nothing about buyers or money.',
  },
};
