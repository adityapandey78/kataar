import type { OrgRole } from '@kataar/shared';
import { authPost } from '@/common/services/api';

export const invite = (email: string, role: OrgRole) => authPost('/organization/invite-member', { email, role });
/** Sends the same invitation again and gives it a new end date. */
export const inviteAgain = (email: string, role: OrgRole) => authPost('/organization/invite-member', { email, role, resend: true });
export const cancelInvitation = (invitationId: string) => authPost('/organization/cancel-invitation', { invitationId });
export const changeRole = (memberId: string, role: OrgRole) => authPost('/organization/update-member-role', { memberId, role });
export const removeMember = (memberId: string) => authPost('/organization/remove-member', { memberIdOrEmail: memberId });
