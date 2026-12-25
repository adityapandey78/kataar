import type { OrgRole } from '@kataar/shared';

export interface RoleChange {
  /** Of the member. */
  id: string;
  name: string;
  from: OrgRole;
  to: OrgRole;
}
