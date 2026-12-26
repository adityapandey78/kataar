'use client';
import { Button } from '@/common/components/button';
import { Key } from '@/common/components/icons';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { PASSKEY_ADDED } from '@/common/helpers/account-messages';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAction } from '@/common/hooks/use-action';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { usePasskeySupport } from '@/common/hooks/use-passkey-support';
import { authClient, throwOnAuthError, useViewer } from '@/common/services/auth-client';
import { passkeysQuery } from '@/common/services/passkeys';

/** Only an offer: when asking for theirs fails, nothing is offered. */
export const PasskeyOffer = ({ className = '' }: { className?: string }) => {
  const { viewer } = useViewer();
  const hasPasskeySupport = usePasskeySupport();
  const { data: passkeys, reload } = useApiQuery(
    viewer && hasPasskeySupport ? passkeysQuery(viewer.email) : null,
  );
  const { busy, error, run } = useAction(explainAuth);
  if (passkeys?.length !== 0) {
    return null;
  }
  const addPasskey = async () => {
    const isAdded = await run(
      () => throwOnAuthError(authClient.passkey.addPasskey()),
      PASSKEY_ADDED,
    );
    // Otherwise, as after a cancelled prompt, the offer stays
    if (isAdded) {
      await reload();
    }
  };
  return (
    <aside
      className={`flex flex-wrap items-center justify-between gap-x-10 gap-y-4 border-y border-line py-5 ${className}`}
    >
      <p className="max-w-xl leading-snug">
        <strong className="font-bold">Skip the email code next time.</strong>{' '}
        <span className="text-mute">
          Add a passkey and sign in with your face, fingerprint or phone PIN.
        </span>
        {error && (
          <span role="alert" className="mt-1 block font-medium text-alert">
            {error}
          </span>
        )}
      </p>
      <Button size={BUTTON_SIZE.SMALL} busy={busy} onClick={() => void addPasskey()}>
        <Key />
        Add a passkey
      </Button>
    </aside>
  );
};
