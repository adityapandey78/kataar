'use client';
import { useSyncExternalStore } from 'react';
import { Button } from '@/common/components/button';
import { Key } from '@/common/components/icons';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { PASSKEY_ADDED } from '@/common/helpers/account-says';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAction } from '@/common/hooks/use-action';
import { useAnswer } from '@/common/hooks/use-answer';
import { authClient, orThrow, useViewer } from '@/common/services/auth-client';
import { passkeysQuestion } from '@/common/services/passkeys';

const neverChanges = () => () => undefined;

/** For someone signed in without one. An offer only: if asking fails, nothing is offered. */
export const PasskeyOffer = ({ className = '' }: { className?: string }) => {
  const { viewer } = useViewer();
  // False while rendering on the server, which cannot know
  const supported = useSyncExternalStore(
    neverChanges,
    () => 'PublicKeyCredential' in window,
    () => false,
  );
  const { data: passkeys, reload } = useAnswer(
    viewer && supported ? passkeysQuestion(viewer.email) : null,
  );
  const { busy, error, run } = useAction(explainAuth);
  if (passkeys?.length !== 0) {
    return null;
  }
  // A cancelled prompt leaves the offer in place
  const add = () =>
    void run(() => orThrow(authClient.passkey.addPasskey()), PASSKEY_ADDED).then((added) =>
      added ? reload() : undefined,
    );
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
      <Button size={BUTTON_SIZE.SMALL} busy={busy} onClick={add}>
        <Key />
        Add a passkey
      </Button>
    </aside>
  );
};
