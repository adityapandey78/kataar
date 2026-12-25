'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { ROUTE } from '@/common/constants/routes';
import { SIGNED_IN } from '@/common/helpers/account-says';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAction } from '@/common/hooks/use-action';
import { useViewer } from '@/common/services/auth-client';
import type { Says } from '@/common/types/helpers';
import { SignInScreen } from '@/modules/auth/components/sign-in-screen';
import { SIGN_IN_STEP } from '@/modules/auth/constants/steps';
import { codeSent, NEW_CODE_SENT } from '@/modules/auth/helpers/says';
import { useResendCountdown } from '@/modules/auth/hooks/use-resend-countdown';
import { sendCode, signInWithCode, signInWithPasskey } from '@/modules/auth/services/auth-api';

const neverChanges = () => () => undefined;

/** Explore is open to all; the tickets it could also lead to are not. A store's own pages already have their way back. */
const lookAround = (storeName: string | null, returnTo: string): string | null => {
  if (storeName !== null) {
    return null;
  }
  return returnTo.startsWith(ROUTE.EXPLORE) ? returnTo : ROUTE.EXPLORE;
};

export const SignInPage = ({
  storeName,
  returnTo,
}: {
  storeName: string | null;
  returnTo: string;
}) => {
  const { viewer, refresh } = useViewer();
  const [step, setStep] = useState<typeof SIGN_IN_STEP.EMAIL | typeof SIGN_IN_STEP.CODE>(
    SIGN_IN_STEP.EMAIL,
  );
  const [email, setEmail] = useState('');
  const { busy, pressed, error, run, clearError } = useAction(explainAuth);
  const [resendIn, startResend] = useResendCountdown();
  // False while rendering on the server, which cannot know.
  const passkeysSupported = useSyncExternalStore(
    neverChanges,
    () => 'PublicKeyCredential' in window,
    () => false,
  );

  // Sent here because the API said that the session has ended, which this tab may not know yet. It would send them back at once
  const [askedAgain, setAskedAgain] = useState(viewer === null);
  useEffect(() => {
    if (!askedAgain) {
      void refresh().finally(() => setAskedAgain(true));
    }
  }, [askedAgain, refresh]);
  // Leaves only once the session has loaded: the next page would otherwise see nobody signed in and send them back here.
  // That page is loaded anew, because what was answered before was for nobody, or for somebody else
  const signedIn = viewer !== null && askedAgain;
  useEffect(() => {
    if (signedIn) {
      window.location.replace(returnTo);
    }
  }, [signedIn, returnTo]);

  const mailCode = async (address: string, says: Says, button?: string) => {
    if (!(await run(() => sendCode(address), says, { button }))) {
      return;
    }
    setEmail(address);
    setStep(SIGN_IN_STEP.CODE);
    startResend();
  };
  /** `signIn` tells the email it signed in with. */
  const enter = (signIn: () => Promise<string>, button?: string) =>
    void run(
      async () => {
        const cameInAs = await signIn();
        await refresh();
        return cameInAs;
      },
      SIGNED_IN,
      { button },
    );

  return (
    <SignInScreen
      storeName={storeName}
      lookAroundHref={lookAround(storeName, returnTo)}
      step={step}
      email={email}
      // Signed in, the next page is on its way
      busy={busy || viewer !== null}
      pressed={pressed}
      error={error}
      passkeysSupported={passkeysSupported}
      resendIn={resendIn}
      onEmail={(address) => void mailCode(address, codeSent(address))}
      onCode={(otp) => enter(() => signInWithCode(email, otp).then(() => email))}
      onResend={() => void mailCode(email, NEW_CODE_SENT, 'resend')}
      onChangeEmail={() => {
        setStep(SIGN_IN_STEP.EMAIL);
        clearError();
      }}
      onPasskey={() => enter(signInWithPasskey, 'passkey')}
    />
  );
};
