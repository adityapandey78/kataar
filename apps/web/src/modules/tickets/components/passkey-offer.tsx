'use client';
import { useEffect, useState } from 'react';
import { Button } from '@/common/components/button';
import { Key } from '@/common/components/icons';
import { PASSKEY_ADDED } from '@/common/helpers/account-says';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAction } from '@/common/hooks/use-action';
import { authClient, orThrow } from '@/common/services/auth-client';

/** For someone signed in without one. An offer only: if asking fails, nothing is offered. */
export function PasskeyOffer({ className = '' }: { className?: string }) {
  const [offered, setOffered] = useState(false);
  const { busy, error, run } = useAction(explainAuth);
  useEffect(() => {
    if (!('PublicKeyCredential' in window)) return;
    authClient.passkey.listUserPasskeys().then(({ data }) => setOffered(data?.length === 0), () => undefined);
  }, []);
  if (!offered) return null;
  // A cancelled prompt leaves the offer in place
  const add = () => void run(() => orThrow(authClient.passkey.addPasskey()), PASSKEY_ADDED).then((added) => added && setOffered(false));
  return (
    <aside className={`flex flex-wrap items-center justify-between gap-x-10 gap-y-4 border-y border-line py-5 ${className}`}>
      <p className="max-w-xl leading-snug">
        <strong className="font-bold">Skip the email code next time.</strong> <span className="text-mute">Add a passkey and sign in with your face, fingerprint or phone PIN.</span>
        {error && (
          <span role="alert" className="mt-1 block font-medium text-alert">
            {error}
          </span>
        )}
      </p>
      <Button size="small" busy={busy} onClick={add}>
        <Key />
        Add a passkey
      </Button>
    </aside>
  );
}
