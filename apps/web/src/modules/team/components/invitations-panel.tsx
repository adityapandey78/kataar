'use client';
import { Mail, Trash } from '@/common/components/icons';
import { Panel, Row, Rows } from '@/common/components/panel';
import { ConfirmButton, TextButton } from '@/common/components/text-button';
import { ROLES } from '@/common/constants/roles';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { explainTeamError, invitationCancelled } from '@/modules/team/helpers/team-messages';
import type { Invitation } from '@/modules/team/types/services';

export const InvitationsPanel = ({
  invitations,
  isTeamBusy,
  resendingId,
  onResend,
  onCancel,
}: {
  invitations: Invitation[];
  isTeamBusy: boolean;
  resendingId: string | undefined;
  onResend(invitation: Invitation): void;
  onCancel(invitationId: string): Promise<unknown>;
}) => {
  const { preferences } = useAccount().account;
  return (
    <Panel title="Invited" aside={invitations.length}>
      <Rows>
        {invitations.map((invitation) => {
          const { id, email, role, expiresAt } = invitation;
          return (
            <Row
              key={id}
              title={email}
              detail={`${ROLES[role].name}. Ends ${formatWhen(expiresAt, preferences)}.`}
              action={
                <>
                  <TextButton
                    busy={resendingId === id}
                    disabled={isTeamBusy}
                    aria-label={`Send again to ${email}`}
                    onClick={() => onResend(invitation)}
                  >
                    <Mail />
                    Send again
                  </TextButton>
                  <ConfirmButton
                    danger
                    icon={<Trash />}
                    disabled={isTeamBusy}
                    label={`Cancel the invitation for ${email}`}
                    title="Cancel this invitation?"
                    body={`The link sent to ${email} stops working.`}
                    confirmLabel="Cancel invitation"
                    cancelLabel="Keep it"
                    explain={explainTeamError}
                    messages={invitationCancelled(email)}
                    onConfirm={() => onCancel(id)}
                  >
                    Cancel
                  </ConfirmButton>
                </>
              }
            />
          );
        })}
      </Rows>
    </Panel>
  );
};
