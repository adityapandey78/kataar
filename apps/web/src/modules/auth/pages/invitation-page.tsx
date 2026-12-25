'use client';
import { useState } from 'react';
import { Button, ButtonLink } from '@/common/components/button';
import { ConfirmButton } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { BUTTON_TONE } from '@/common/constants/looks';
import { ROLES } from '@/common/constants/roles';
import { ROUTE } from '@/common/constants/routes';
import { SIGNED_OUT } from '@/common/helpers/account-says';
import { explainAuth } from '@/common/helpers/auth-message';
import { loginPath } from '@/common/helpers/sign-in-path';
import { useAction } from '@/common/hooks/use-action';
import { useAnswer } from '@/common/hooks/use-answer';
import { accountQuestion, signOut } from '@/common/services/account';
import { Entrance } from '@/modules/auth/components/entrance';
import { declined as declinedSays, joined as joinedSays } from '@/modules/auth/helpers/says';
import {
  acceptInvitation,
  invitationQuestion,
  rejectInvitation,
} from '@/modules/auth/services/auth-api';

export const InvitationPage = ({ invitationId }: { invitationId: string }) => {
  const { data: account, error: accountError, reload: reloadAccount } = useAnswer(accountQuestion);
  const { busy, error, run } = useAction(explainAuth);
  const [declined, setDeclined] = useState(false);
  const {
    data: found,
    error: invitationError,
    reload: reloadInvitation,
  } = useAnswer(account ? invitationQuestion(account.user.id, invitationId) : null);

  if (account === null) {
    const here = `${ROUTE.INVITATIONS}/${invitationId}`;
    return (
      <Entrance title="You are invited">
        <p className="mb-6 text-lg leading-snug">
          Use the email address the invitation was sent to, so we know it is you.
        </p>
        <div className="grid gap-4">
          <ButtonLink
            href={`${ROUTE.SIGNUP}?next=${encodeURIComponent(here)}`}
            tone={BUTTON_TONE.PRIMARY}
          >
            Create an account
          </ButtonLink>
          <ButtonLink href={loginPath(here)}>I have an account</ButtonLink>
        </div>
      </Entrance>
    );
  }
  if (!found) {
    return (
      <Entrance title={invitationError || accountError ? 'Your invitation' : null}>
        {account ? (
          <Waiting what="your invitation" error={invitationError} onRetry={reloadInvitation} />
        ) : (
          <Waiting what="your account" error={accountError} onRetry={reloadAccount} />
        )}
      </Entrance>
    );
  }
  if ('refusal' in found) {
    return (
      <Entrance
        title={
          found.misdirected
            ? 'This invitation is for someone else'
            : 'This invitation no longer works'
        }
        error={error ?? found.refusal}
      >
        <p className="text-lg leading-snug">
          You are signed in as <strong className="break-words">{account?.user.email}</strong>.
        </p>
        {found.misdirected && (
          <Button
            className="mt-6"
            busy={busy}
            onClick={() => void run(signOut, SIGNED_OUT, { leave: () => window.location.reload() })}
          >
            Use another account
          </Button>
        )}
      </Entrance>
    );
  }
  const { invitation } = found;
  if (declined) {
    return (
      <Entrance title="You said no" progress={1}>
        <p className="text-lg leading-snug">
          You did not join {invitation.organizationName}. You can close this page.
        </p>
      </Entrance>
    );
  }

  const role = ROLES[invitation.role];
  return (
    <Entrance title={`Join ${invitation.organizationName}`} progress={0.6} error={error}>
      <p className="text-lg leading-snug">
        <strong className="break-words">{invitation.inviterEmail}</strong> asked you to join as{' '}
        <strong>{role.name}</strong>.
      </p>
      <p className="mt-2 mb-6 text-mute">{role.summary}</p>
      <div className="grid gap-4">
        <Button
          tone={BUTTON_TONE.PRIMARY}
          busy={busy}
          onClick={() =>
            void run(
              () => acceptInvitation(invitationId),
              joinedSays(invitation.organizationName, role.name),
              { leave: () => window.location.assign(ROUTE.DASHBOARD) },
            )
          }
        >
          Join
        </Button>
        <ConfirmButton
          title="Decline this invitation?"
          body={`You do not join ${invitation.organizationName}. To join later, you need a new invitation.`}
          keep="Keep it"
          danger
          disabled={busy}
          explain={explainAuth}
          says={declinedSays(invitation.organizationName)}
          onConfirm={() => rejectInvitation(invitationId).then(() => setDeclined(true))}
        >
          Decline
        </ConfirmButton>
      </div>
    </Entrance>
  );
};
