import type { OrgRole } from '@kataar/shared';

export interface Invitation {
  id: string;
  role: OrgRole;
  organizationName: string;
  inviterEmail: string;
}
