'use client';
import { useEffect, useState } from 'react';
import { Button, ButtonLink } from '@/common/components/button';
import { PageStatus } from '@/common/components/page-status';
import { ROLES } from '@/common/constants/roles';
import { loginPath } from '@/common/helpers/sign-in-path';
import { useAction } from '@/common/hooks/use-action';
import { useLoaded } from '@/common/hooks/use-loaded';
import { fetchAccount, signOut } from '@/common/services/account';
import { ApiError } from '@/common/services/api';
import { Entrance } from '@/modules/auth/components/entrance';
import { explainAuth } from '@/common/helpers/auth-message';
import { acceptInvitation, fetchInvitation, type Invitation, rejectInvitation } from '@/modules/auth/services/auth-api';

export function InvitationPage({ invitationId }: { invitationId: string }) {
  const { data: account, error: accountError } = useLoaded(fetchAccount);
  const { busy, error, run } = useAction(explainAuth);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [refusal, setRefusal] = useState<{ message: string; final: boolean } | null>(null);
  const [declined, setDeclined] = useState(false);
  const signedIn = Boolean(account);

  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    fetchInvitation(invitationId).then(
      (found) => current && setInvitation(found),
      (failure: unknown) => current && setRefusal({ message: explainAuth(failure), final: failure instanceof ApiError }),
    );
    return () => {
      current = false;
    };
  }, [signedIn, invitationId]);

  if (account === null) {
    const here = `/invitations/${invitationId}`;
    return (
      <Entrance title="You are invited">
        <p className="mb-6 text-lg leading-snug">Use the email address the invitation was sent to, so we know it is you.</p>
        <div className="grid gap-4">
          <ButtonLink href={`/signup?next=${encodeURIComponent(here)}`} tone="rani">
            Create an account
          </ButtonLink>
          <ButtonLink href={loginPath(here)}>I have an account</ButtonLink>
        </div>
      </Entrance>
    );
  }
  if (refusal && !refusal.final) return <PageStatus error={refusal.message} />;
  if (refusal) {
    return (
      <Entrance title="Not this one" error={error ?? refusal.message}>
        <p className="mb-6 text-lg leading-snug">
          You are signed in as <strong className="break-words">{account?.user.email}</strong>.
        </p>
        <Button busy={busy} onClick={() => void run(signOut).then((out) => out && window.location.reload())}>
          Use another account
        </Button>
      </Entrance>
    );
  }
  if (declined) {
    return (
      <Entrance title="Declined" progress={1}>
        <p className="text-lg leading-snug">You did not join {invitation?.organizationName}. You can close this page.</p>
      </Entrance>
    );
  }
  if (!invitation) return <PageStatus error={accountError} />;

  const role = ROLES[invitation.role];
  return (
    <Entrance title={`Join ${invitation.organizationName}`} progress={0.6} error={error}>
      <p className="text-lg leading-snug">
        <strong className="break-words">{invitation.inviterEmail}</strong> asked you to join as <strong>{role.name}</strong>.
      </p>
      <p className="mt-2 mb-6 text-mute">{role.summary}</p>
      <div className="grid gap-4">
        <Button tone="rani" busy={busy} onClick={() => void run(() => acceptInvitation(invitationId)).then((joined) => joined && window.location.assign('/dashboard'))}>
          Join
        </Button>
        <Button size="small" disabled={busy} onClick={() => void run(() => rejectInvitation(invitationId)).then(setDeclined)}>
          Decline
        </Button>
      </div>
    </Entrance>
  );
}
