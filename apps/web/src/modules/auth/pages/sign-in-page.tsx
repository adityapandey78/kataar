'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { authClient, useViewer } from '@/common/services/auth-client';
import { SignInScreen } from '@/modules/auth/components/sign-in-screen';
import { RESEND_SECONDS } from '@/modules/auth/constants';

const neverChanges = () => () => undefined;

/** The auth client answers with an error instead of throwing one, but still throws when the network fails. */
type AuthAnswer = { error: { message?: string; code?: string } | null };

export function SignInPage({ storeName, returnTo }: { storeName: string; returnTo: string }) {
  const router = useRouter();
  const { viewer, refresh } = useViewer();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  // False while rendering on the server, which cannot know.
  const passkeysSupported = useSyncExternalStore(neverChanges, () => 'PublicKeyCredential' in window, () => false);

  // Leaves only once the session has loaded: the next page would otherwise see nobody signed in and send them back here.
  const signedIn = viewer !== null;
  useEffect(() => {
    if (signedIn) router.replace(returnTo);
  }, [signedIn, router, returnTo]);

  useEffect(() => {
    if (resendIn === 0) return;
    const timer = setTimeout(() => setResendIn(resendIn - 1), 1_000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const attempt = async (call: () => Promise<AuthAnswer>, onDone: () => void | Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      const { error: refusal } = await call();
      if (refusal) setError(messageFor(refusal));
      else await onDone();
    } catch {
      setError('We could not reach Kataar. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const sendCode = (address: string) =>
    attempt(
      () => authClient.emailOtp.sendVerificationOtp({ email: address, type: 'sign-in' }),
      () => {
        setEmail(address);
        setStep('code');
        setResendIn(RESEND_SECONDS);
      },
    );

  return (
    <SignInScreen
      storeName={storeName}
      step={step}
      email={email}
      busy={busy}
      error={error}
      passkeysSupported={passkeysSupported}
      resendIn={resendIn}
      onEmail={(address) => void sendCode(address)}
      onCode={(otp) => void attempt(() => authClient.signIn.emailOtp({ email, otp }), refresh)}
      onResend={() => void sendCode(email)}
      onChangeEmail={() => {
        setStep('email');
        setError(null);
      }}
      onPasskey={() => void attempt(() => authClient.signIn.passkey(), refresh)}
    />
  );
}

function messageFor({ code, message }: { code?: string; message?: string }): string {
  switch (code) {
    case 'INVALID_OTP':
      return 'That code is not right. Check it and try again.';
    case 'OTP_EXPIRED':
      return 'That code has expired. Ask for a new one.';
    case 'TOO_MANY_ATTEMPTS':
      return 'Too many wrong codes. Ask for a new one.';
    case 'AUTH_CANCELLED':
    case 'PASSKEY_NOT_FOUND':
      return 'No passkey was used. Sign in with your email instead.';
    default:
      return message ?? 'Something went wrong. Try again.';
  }
}
