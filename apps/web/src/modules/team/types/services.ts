import type { OrgRole } from '@kataar/shared';
import type { Team } from '@/common/types/services';

export type Invitation = Team['invitations'][number];

export interface RoleChange {
  id: string;
  name: string;
  from: OrgRole;
  to: OrgRole;
}
