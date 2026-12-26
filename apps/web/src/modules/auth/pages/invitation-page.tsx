'use client';
import { useState } from 'react';
import { LoadingOrError } from '@/common/components/waiting';
import { ROLES } from '@/common/constants/roles';
import { ROUTE } from '@/common/constants/routes';
import { SIGNED_OUT } from '@/common/helpers/account-messages';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAction } from '@/common/hooks/use-action';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { accountQuery, signOut } from '@/common/services/account';
import { Entrance } from '@/modules/auth/components/entrance';
import {
  OpenInvitation,
  RefusedInvitation,
  SignInForInvitation,
} from '@/modules/auth/components/invitation-steps';
import { joinMessages } from '@/modules/auth/helpers/auth-messages';
import {
  acceptInvitation,
  invitationQuery,
  rejectInvitation,
} from '@/modules/auth/services/auth-api';
import type { Invitation } from '@/modules/auth/types/services';

/** Every step stands in the same `Entrance`, which moves the focus from title to title. */
export const InvitationPage = ({ invitationId }: { invitationId: string }) => {
  const { data: account, error: accountError, reload: reloadAccount } = useApiQuery(accountQuery);
  const { busy, error, run } = useAction(explainAuth);
  const [isDeclined, setIsDeclined] = useState(false);
  const {
    data: answer,
    error: invitationError,
    reload: reloadInvitation,
  } = useApiQuery(account ? invitationQuery(account.user.id, invitationId) : null);

  const join = ({ organizationName, role }: Invitation) =>
    void run(
      () => acceptInvitation(invitationId),
      joinMessages(organizationName, ROLES[role].name),
      { navigate: () => window.location.assign(ROUTE.DASHBOARD) },
    );
  const decline = () => rejectInvitation(invitationId).then(() => setIsDeclined(true));
  const switchAccount = () =>
    void run(signOut, SIGNED_OUT, { navigate: () => window.location.reload() });

  if (account === null) {
    return (
      <Entrance title="You are invited">
        <SignInForInvitation invitationPath={`${ROUTE.INVITATIONS}/${invitationId}`} />
      </Entrance>
    );
  }
  if (!answer) {
    return (
      <Entrance title={invitationError || accountError ? 'Your invitation' : null}>
        {account ? (
          <LoadingOrError
            what="your invitation"
            error={invitationError}
            onRetry={reloadInvitation}
          />
        ) : (
          <LoadingOrError what="your account" error={accountError} onRetry={reloadAccount} />
        )}
      </Entrance>
    );
  }
  if ('refusal' in answer) {
    const { refusal, isForSomebodyElse } = answer;
    return (
      <Entrance
        title={
          isForSomebodyElse
            ? 'This invitation is for someone else'
            : 'This invitation no longer works'
        }
        error={error ?? refusal}
      >
        <RefusedInvitation
          email={account?.user.email}
          canUseAnotherAccount={isForSomebodyElse}
          busy={busy}
          onSignOut={switchAccount}
        />
      </Entrance>
    );
  }

  const { invitation } = answer;
  if (isDeclined) {
    return (
      <Entrance title="You said no" progress={1}>
        <p className="text-lg leading-snug">
          You did not join {invitation.organizationName}. You can close this page.
        </p>
      </Entrance>
    );
  }
  return (
    <Entrance title={`Join ${invitation.organizationName}`} progress={0.6} error={error}>
      <OpenInvitation
        invitation={invitation}
        busy={busy}
        onJoin={() => join(invitation)}
        onDecline={decline}
      />
    </Entrance>
  );
};
