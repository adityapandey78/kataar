'use client';
import { useState } from 'react';
import { ORG_ROLES } from '@kataar/shared';
import { NoAccess } from '@/common/components/no-access';
import { Notice } from '@/common/components/notice';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { NothingYet, Panel, Row, Rows, RowsBlank } from '@/common/components/panel';
import { ConfirmButton, TextButton } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { ROLES } from '@/common/constants/roles';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { useLoaded } from '@/common/hooks/use-loaded';
import { fetchTeam } from '@/common/services/team';
import { InviteForm } from '@/modules/team/components/invite-form';
import { MemberActions } from '@/modules/team/components/member-actions';
import { cancelInvitation, changeRole, invite, inviteAgain, removeMember } from '@/modules/team/services/team-api';

export function TeamPage() {
  const { can } = useAccount();
  if (!can('team.manage')) return <NoAccess to="the team" />;
  return <ManageTeam />;
}

function ManageTeam() {
  const { active, account } = useAccount();
  const { data: team, error: loadError, reload } = useLoaded(fetchTeam);
  const { busy, error, run } = useAction();
  const [done, setDone] = useState('');

  /** Busy until the new list is there, so nobody acts on the old one. */
  const settle = async (action: () => Promise<unknown>, outcome: string) => {
    setDone('');
    await action();
    await reload();
    setDone(outcome);
  };
  const change = (action: () => Promise<unknown>, outcome: string) => run(() => settle(action, outcome));
  // Only an owner decides who else is one; the API holds to the same rule.
  const choices = ORG_ROLES.filter((role) => role !== 'owner' || active.role === 'owner');
  const { members, invitations } = team ?? { members: [], invitations: [] };

  return (
    <Page>
      <PageTitle>Team</PageTitle>
      <div className="grid items-start gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-14">
          {error && <Notice error>{error}</Notice>}
          <output className={done ? 'text-lg font-bold break-words' : 'sr-only'}>{done}</output>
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
                        onRole={(next) => void change(() => changeRole(id, next), `${name} is now ${ROLES[next].name}`)}
                        onRemove={() => settle(() => removeMember(id), `${name} was removed`)}
                      />
                    }
                  />
                );
              })}
            </Rows>
            {members.length === 1 && invitations.length === 0 && (
              <div className="-mt-px">
                <NothingYet title="It is just you so far">Invite someone to help with events, orders or refunds. A role decides what they see.</NothingYet>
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
                        <TextButton disabled={busy} aria-label={`Send again to ${email}`} onClick={() => void change(() => inviteAgain(email, role), `Sent again to ${email}`)}>
                          Send again
                        </TextButton>
                        <ConfirmButton
                          danger
                          disabled={busy}
                          label={`Cancel the invitation for ${email}`}
                          title="Cancel this invitation?"
                          body={`The link sent to ${email} stops working.`}
                          confirmLabel="Cancel invitation"
                          keep="Keep it"
                          onConfirm={() => settle(() => cancelInvitation(id), `The invitation for ${email} is cancelled`)}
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
        {(team || loadError) && <InviteForm choices={choices} busy={busy} onInvite={(email, role) => change(() => invite(email, role), `Invitation sent to ${email}`)} />}
      </div>
    </Page>
  );
}
