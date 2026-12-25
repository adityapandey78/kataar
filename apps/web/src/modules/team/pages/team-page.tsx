'use client';
import { ORG_ROLE, ORG_ROLES, PERMISSION } from '@kataar/shared';
import { Mail, Trash } from '@/common/components/icons';
import { NoAccess } from '@/common/components/no-access';
import { Notice } from '@/common/components/notice';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { NothingYet, Panel, Row, Rows, RowsBlank } from '@/common/components/panel';
import { ConfirmButton, TextButton } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { NOTICE_TONE } from '@/common/constants/looks';
import { ROLES } from '@/common/constants/roles';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { useAnswer } from '@/common/hooks/use-answer';
import { teamQuestion } from '@/common/services/team';
import type { Says } from '@/common/types/helpers';
import { InviteForm } from '@/modules/team/components/invite-form';
import { MemberActions } from '@/modules/team/components/member-actions';
import {
  explainTeam,
  invitationCancelled,
  invitedAgain,
  roleSays,
} from '@/modules/team/helpers/says';
import {
  cancelInvitation,
  changeRole,
  invite,
  inviteAgain,
  removeMember,
  undoRole,
} from '@/modules/team/services/team-api';
import type { RoleChange } from '@/modules/team/types/services';

export const TeamPage = () => {
  const { can } = useAccount();
  if (!can(PERMISSION.TEAM_MANAGE)) {
    return <NoAccess to="the team" />;
  }
  return <ManageTeam />;
};

const ManageTeam = () => {
  const { active, account } = useAccount();
  const { data: team, error: loadError, reload } = useAnswer(teamQuestion);
  const { busy, pressed, error, run } = useAction(explainTeam);

  /** Busy until the new list is there, so nobody acts on the old one. */
  const settle = async (action: Promise<unknown>) => {
    await action;
    await reload();
  };
  const change = (id: string, action: Promise<unknown>, says: Says) =>
    void run(() => settle(action), says, { button: id });
  const giveRole = (given: RoleChange) =>
    change(
      given.id,
      changeRole(given.id, given.to),
      roleSays(given, () => undoRole(given, account).finally(reload)),
    );
  // Only an owner decides who else is one; the API holds to the same rule.
  const choices = ORG_ROLES.filter(
    (role) => role !== ORG_ROLE.OWNER || active.role === ORG_ROLE.OWNER,
  );
  const { members, invitations } = team ?? { members: [], invitations: [] };

  return (
    <Page>
      <PageTitle>Team</PageTitle>
      <div className="grid items-start gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-14">
          {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
          <Panel title="People" aside={team && members.length}>
            {(loadError || !team) && (
              <Waiting what="your team" error={loadError} onRetry={reload} lead>
                <RowsBlank rows={4} />
              </Waiting>
            )}
            <Rows>
              {members.map(({ id, userId, name: ownName, email, role }) => {
                // Empty for someone who has only ever signed in with a code
                const name = ownName || email;
                return (
                  <Row
                    key={id}
                    title={name}
                    detail={email}
                    action={
                      <MemberActions
                        key={role}
                        name={name}
                        organization={active.name}
                        role={role}
                        self={userId === account.user.id}
                        choices={choices}
                        busy={busy}
                        changing={busy && pressed === id}
                        onRole={(next) => giveRole({ id, name, from: role, to: next })}
                        onRemove={() => settle(removeMember(id))}
                      />
                    }
                  />
                );
              })}
            </Rows>
            {members.length === 1 && invitations.length === 0 && (
              <div className="-mt-px">
                <NothingYet title="It is just you so far">
                  Invite someone to help with events, orders or refunds. A role decides what they
                  see.
                </NothingYet>
              </div>
            )}
          </Panel>
          {invitations.length > 0 && (
            <Panel title="Invited" aside={invitations.length}>
              <Rows>
                {invitations.map(({ id, email, role, expiresAt }) => (
                  <Row
                    key={id}
                    title={email}
                    detail={`${ROLES[role].name}. Ends ${formatWhen(expiresAt, account.preferences)}.`}
                    action={
                      <>
                        <TextButton
                          busy={busy && pressed === id}
                          disabled={busy}
                          aria-label={`Send again to ${email}`}
                          onClick={() => change(id, inviteAgain(email, role), invitedAgain(email))}
                        >
                          <Mail />
                          Send again
                        </TextButton>
                        <ConfirmButton
                          danger
                          icon={<Trash />}
                          disabled={busy}
                          label={`Cancel the invitation for ${email}`}
                          title="Cancel this invitation?"
                          body={`The link sent to ${email} stops working.`}
                          confirmLabel="Cancel invitation"
                          keep="Keep it"
                          explain={explainTeam}
                          says={invitationCancelled(email)}
                          onConfirm={() => settle(cancelInvitation(id))}
                        >
                          Cancel
                        </ConfirmButton>
                      </>
                    }
                  />
                ))}
              </Rows>
            </Panel>
          )}
        </div>
        {/* Not above a list that is still to grow, or the form would run away on a phone */}
        {(team || loadError) && (
          <InviteForm
            choices={choices}
            disabled={busy}
            onInvite={(email, role) => settle(invite(email, role))}
          />
        )}
      </div>
    </Page>
  );
};
