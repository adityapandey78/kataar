'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAction } from '@/common/hooks/use-action';
import { authClient, orThrow, useViewer } from '@/common/services/auth-client';
import { SignInScreen } from '@/modules/auth/components/sign-in-screen';
import { useResendCountdown } from '@/modules/auth/hooks/use-resend-countdown';
import { sendCode, signInWithCode } from '@/modules/auth/services/auth-api';

const neverChanges = () => () => undefined;

/** Explore is open to all; the tickets it could also lead to are not. A store's own pages already have their way back. */
function lookAround(storeName: string | null, returnTo: string): string | null {
  if (storeName !== null) return null;
  return returnTo.startsWith('/explore') ? returnTo : '/explore';
}

export function SignInPage({ storeName, returnTo }: { storeName: string | null; returnTo: string }) {
  const router = useRouter();
  const { viewer, refresh } = useViewer();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const { busy, error, run, clearError } = useAction(explainAuth);
  const [resendIn, startResend] = useResendCountdown();
  // False while rendering on the server, which cannot know.
  const passkeysSupported = useSyncExternalStore(neverChanges, () => 'PublicKeyCredential' in window, () => false);

  // Leaves only once the session has loaded: the next page would otherwise see nobody signed in and send them back here.
  const signedIn = viewer !== null;
  useEffect(() => {
    if (signedIn) router.replace(returnTo);
  }, [signedIn, router, returnTo]);

  const mailCode = async (address: string) => {
    if (!(await run(() => sendCode(address)))) return;
    setEmail(address);
    setStep('code');
    startResend();
  };
  const enter = (signIn: () => Promise<unknown>) =>
    void run(async () => {
      await signIn();
      await refresh();
    });

  return (
    <SignInScreen
      storeName={storeName}
      lookAroundHref={lookAround(storeName, returnTo)}
      step={step}
      email={email}
      busy={busy}
      error={error}
      passkeysSupported={passkeysSupported}
      resendIn={resendIn}
      onEmail={(address) => void mailCode(address)}
      onCode={(otp) => enter(() => signInWithCode(email, otp))}
      onResend={() => void mailCode(email)}
      onChangeEmail={() => {
        setStep('email');
        clearError();
      }}
      onPasskey={() => enter(() => orThrow(authClient.signIn.passkey()))}
    />
  );
}
