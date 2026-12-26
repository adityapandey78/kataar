import { Button, ButtonLink } from '@/common/components/button';
import { ConfirmButton } from '@/common/components/text-button';
import { BUTTON_TONE } from '@/common/constants/looks';
import { ROLES } from '@/common/constants/roles';
import { explainAuth } from '@/common/helpers/auth-message';
import { loginPath, signupPath } from '@/common/helpers/sign-in-path';
import { declineMessages } from '@/modules/auth/helpers/auth-messages';
import type { OpenInvitationProps } from '@/modules/auth/types/components';

export const SignInForInvitation = ({ invitationPath }: { invitationPath: string }) => (
  <>
    <p className="mb-6 text-lg leading-snug">
      Use the email address the invitation was sent to, so we know it is you.
    </p>
    <div className="grid gap-4">
      <ButtonLink href={signupPath(invitationPath)} tone={BUTTON_TONE.PRIMARY}>
        Create an account
      </ButtonLink>
      <ButtonLink href={loginPath(invitationPath)}>I have an account</ButtonLink>
    </div>
  </>
);

export const RefusedInvitation = ({
  email,
  canUseAnotherAccount,
  busy,
  onSignOut,
}: {
  email: string | undefined;
  canUseAnotherAccount: boolean;
  busy: boolean;
  onSignOut(): void;
}) => (
  <>
    <p className="text-lg leading-snug">
      You are signed in as <strong className="break-words">{email}</strong>.
    </p>
    {canUseAnotherAccount && (
      <Button className="mt-6" busy={busy} onClick={onSignOut}>
        Use another account
      </Button>
    )}
  </>
);

export const OpenInvitation = ({ invitation, busy, onJoin, onDecline }: OpenInvitationProps) => {
  const { organizationName, inviterEmail } = invitation;
  const role = ROLES[invitation.role];
  return (
    <>
      <p className="text-lg leading-snug">
        <strong className="break-words">{inviterEmail}</strong> asked you to join as{' '}
        <strong>{role.name}</strong>.
      </p>
      <p className="mt-2 mb-6 text-mute">{role.summary}</p>
      <div className="grid gap-4">
        <Button tone={BUTTON_TONE.PRIMARY} busy={busy} onClick={onJoin}>
          Join
        </Button>
        <ConfirmButton
          title="Decline this invitation?"
          body={`You do not join ${organizationName}. To join later, you need a new invitation.`}
          cancelLabel="Keep it"
          danger
          disabled={busy}
          explain={explainAuth}
          messages={declineMessages(organizationName)}
          onConfirm={onDecline}
        >
          Decline
        </ConfirmButton>
      </div>
    </>
  );
};
