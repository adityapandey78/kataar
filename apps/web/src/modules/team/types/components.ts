import type { OrgRole } from '@kataar/shared';

export interface InviteFormProps {
  choices: readonly OrgRole[];
  disabled: boolean;
  onInvite(email: string, role: OrgRole): Promise<unknown>;
}

export interface MemberActionsProps {
  name: string;
  organization: string;
  role: OrgRole;
  self: boolean;
  /** The roles this person may give. Whoever has another one is out of their reach. */
  choices: readonly OrgRole[];
  /** Somebody on the team is being changed. */
  busy: boolean;
  /** And it is this one. */
  changing: boolean;
  onRole(role: OrgRole): void;
  onRemove(): Promise<unknown>;
}
