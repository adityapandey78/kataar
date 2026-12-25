import type { OrgRole } from '@kataar/shared';

/** How roles are named and explained to people. What they may do is decided in `@kataar/shared`. */
export const ROLES: Readonly<Record<OrgRole, { name: string; summary: string }>> = {
  owner: { name: 'Owner', summary: 'Everything, including who else is an owner.' },
  admin: { name: 'Admin', summary: 'Everything except changing owners and the bank account.' },
  event_manager: {
    name: 'Event manager',
    summary: 'Sets up venues and events, and sells at the box office.',
  },
  finance: { name: 'Finance', summary: 'Sees orders and payouts, and gives refunds.' },
  support: { name: 'Support', summary: 'Helps buyers: sees their orders and gives refunds.' },
  gate_staff: {
    name: 'Gate staff',
    summary: 'Sees venues and events, and nothing about buyers or money.',
  },
};
