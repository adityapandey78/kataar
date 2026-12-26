'use client';
import { ORG_ROLE, ORG_ROLES, PERMISSION } from '@kataar/shared';
import { NoAccess } from '@/common/components/no-access';
import { Notice } from '@/common/components/notice';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { NOTICE_TONE } from '@/common/constants/looks';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { teamQuery } from '@/common/services/team';
import { InvitationsPanel } from '@/modules/team/components/invitations-panel';
import { InviteForm } from '@/modules/team/components/invite-form';
import { MembersPanel } from '@/modules/team/components/members-panel';
import {
  explainTeamError,
  invitationSentAgain,
  roleMessages,
} from '@/modules/team/helpers/team-messages';
import {
  cancelInvitation,
  changeRole,
  removeMember,
  resendInvitation,
  sendInvitation,
  undoRole,
} from '@/modules/team/services/team-api';
import type { Invitation, RoleChange } from '@/modules/team/types/services';

export const TeamPage = () => {
  return useAccount().can(PERMISSION.TEAM_MANAGE) ? <ManageTeam /> : <NoAccess to="the team" />;
};

const ManageTeam = () => {
  const { active, account } = useAccount();
  const team = useApiQuery(teamQuery);
  const { busy, pressed, error, run } = useAction(explainTeamError);
  const invitations = team.data?.invitations ?? [];
  const busyId = busy ? pressed : undefined;
  // Only an owner decides who else is one; the API holds to the same rule.
  const roleChoices = ORG_ROLES.filter(
    (role) => role !== ORG_ROLE.OWNER || active.role === ORG_ROLE.OWNER,
  );

  // Each change ends with the new list, so nobody acts on the old one
  const giveRole = (change: RoleChange) =>
    void run(
      () => changeRole(change.id, change.to).then(team.reload),
      roleMessages(change, () => undoRole(change, account).finally(team.reload)),
      { buttonName: change.id },
    );
  const inviteAgain = ({ id, email, role }: Invitation) =>
    void run(() => resendInvitation(email, role).then(team.reload), invitationSentAgain(email), {
      buttonName: id,
    });

  return (
    <Page>
      <PageTitle>Team</PageTitle>
      <div className="grid items-start gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-14">
          {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
          <MembersPanel
            team={team}
            roleChoices={roleChoices}
            isTeamBusy={busy}
            changingId={busyId}
            onChangeRole={giveRole}
            onRemove={(memberId) => removeMember(memberId).then(team.reload)}
          />
          {invitations.length > 0 && (
            <InvitationsPanel
              invitations={invitations}
              isTeamBusy={busy}
              resendingId={busyId}
              onResend={inviteAgain}
              onCancel={(invitationId) => cancelInvitation(invitationId).then(team.reload)}
            />
          )}
        </div>
        {/* Not above a list that is still to grow, or the form would run away on a phone */}
        {(team.data || team.error) && (
          <InviteForm
            roleChoices={roleChoices}
            disabled={busy}
            onInvite={(email, role) => sendInvitation(email, role).then(team.reload)}
          />
        )}
      </div>
    </Page>
  );
};
