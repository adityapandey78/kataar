import type { OrgRole } from '@kataar/shared';
import { accountQuery } from '@/common/services/account';
import { authPost } from '@/common/services/api';
import { teamQuery } from '@/common/services/team';
import type { Account } from '@/common/types/services';
import { ROLE_CONFLICT, type RoleConflict } from '@/modules/team/constants/team';
import type { RoleChange } from '@/modules/team/types/services';

export const sendInvitation = (email: string, role: OrgRole) =>
  authPost('/organization/invite-member', { email, role });
/** The invitation gets a new end date. */
export const resendInvitation = (email: string, role: OrgRole) =>
  authPost('/organization/invite-member', { email, role, resend: true });
export const cancelInvitation = (invitationId: string) =>
  authPost('/organization/cancel-invitation', { invitationId });
export const changeRole = (memberId: string, role: OrgRole) =>
  authPost('/organization/update-member-role', { memberId, role });
export const removeMember = (memberId: string) =>
  authPost('/organization/remove-member', { memberIdOrEmail: memberId });

/** Something else happened since the role was changed: they have this role now, or are gone, or another tab acts for somebody else. */
export class RoleChangedElsewhereError extends Error {
  constructor(readonly by: OrgRole | RoleConflict) {
    super(by);
  }
}

/** Gives the old role back, unless somebody has changed it since. `account`: who changed it, and for which organization. */
export const undoRole = async ({ id, from, to }: RoleChange, account: Account): Promise<void> => {
  const now = await accountQuery.fetch();
  if (now && (now.user.id !== account.user.id || now.active?.id !== account.active?.id)) {
    throw new RoleChangedElsewhereError(ROLE_CONFLICT.ELSEWHERE);
  }
  const role = (await teamQuery.fetch()).members.find((member) => member.id === id)?.role;
  // ponytail: whoever changes it between this look and the next line is overruled, until the API takes the role it should replace
  if (role !== to) {
    throw new RoleChangedElsewhereError(role ?? ROLE_CONFLICT.GONE);
  }
  await changeRole(id, from);
};
