import type { OrgRole } from '@kataar/shared';

export interface InviteFormProps {
  roleChoices: readonly OrgRole[];
  disabled: boolean;
  onInvite(email: string, role: OrgRole): Promise<unknown>;
}

export interface MemberActionsProps {
  name: string;
  organization: string;
  role: OrgRole;
  isSelf: boolean;
  /** The roles this person may give. Whoever has another one is out of their reach. */
  roleChoices: readonly OrgRole[];
  isTeamBusy: boolean;
  isChangingRole: boolean;
  onChangeRole(role: OrgRole): void;
  onRemove(): Promise<unknown>;
}
