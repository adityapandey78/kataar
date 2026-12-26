'use client';
import type { OrgRole } from '@kataar/shared';
import { BlankRows, NothingYet, Panel, Row, Rows } from '@/common/components/panel';
import { LoadingOrError } from '@/common/components/waiting';
import { useAccount } from '@/common/hooks/use-account';
import type { QueryResult } from '@/common/types/hooks';
import type { Team } from '@/common/types/services';
import { MemberActions } from '@/modules/team/components/member-actions';
import type { RoleChange } from '@/modules/team/types/services';

export const MembersPanel = ({
  team: { data: team, error, reload },
  roleChoices,
  isTeamBusy,
  changingId,
  onChangeRole,
  onRemove,
}: {
  team: QueryResult<Team>;
  roleChoices: readonly OrgRole[];
  isTeamBusy: boolean;
  changingId: string | undefined;
  onChangeRole(change: RoleChange): void;
  onRemove(memberId: string): Promise<unknown>;
}) => {
  const { active, account } = useAccount();
  const isAlone = team?.members.length === 1 && team.invitations.length === 0;
  return (
    <Panel title="People" aside={team?.members.length}>
      {(error || !team) && (
        <LoadingOrError what="your team" error={error} onRetry={reload} isMain>
          <BlankRows rows={4} />
        </LoadingOrError>
      )}
      <Rows>
        {team?.members.map(({ id, userId, name: ownName, email, role }) => {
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
                  isSelf={userId === account.user.id}
                  roleChoices={roleChoices}
                  isTeamBusy={isTeamBusy}
                  isChangingRole={changingId === id}
                  onChangeRole={(to) => onChangeRole({ id, name, from: role, to })}
                  onRemove={() => onRemove(id)}
                />
              }
            />
          );
        })}
      </Rows>
      {isAlone && (
        <div className="-mt-px">
          <NothingYet title="It is just you so far">
            Invite someone to help with events, orders or refunds. A role decides what they see.
          </NothingYet>
        </div>
      )}
    </Panel>
  );
};
