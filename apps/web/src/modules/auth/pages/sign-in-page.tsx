'use client';
import { useState } from 'react';
import { BUTTON_NAME } from '@/common/constants/buttons';
import { ROUTE } from '@/common/constants/routes';
import { SIGNED_IN } from '@/common/helpers/account-messages';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAction } from '@/common/hooks/use-action';
import { usePasskeySupport } from '@/common/hooks/use-passkey-support';
import type { ActionMessages } from '@/common/types/helpers';
import { SignInScreen } from '@/modules/auth/components/sign-in-screen';
import { codeMessages, NEW_CODE_MESSAGES } from '@/modules/auth/helpers/auth-messages';
import { useConfirmedViewer } from '@/modules/auth/hooks/use-confirmed-viewer';
import { useRedirect } from '@/modules/auth/hooks/use-redirect';
import { useResendCountdown } from '@/modules/auth/hooks/use-resend-countdown';
import { sendCode, signInWithCode, signInWithPasskey } from '@/modules/auth/services/auth-api';

export const SignInPage = ({
  storeName,
  returnTo,
}: {
  storeName: string | null;
  returnTo: string;
}) => {
  const { viewer, isSignedIn, refresh } = useConfirmedViewer();
  const { busy, pressed, error, run, clearError } = useAction(explainAuth);
  const [isCodeSent, setIsCodeSent] = useState(false);
  const [email, setEmail] = useState('');
  const [resendIn, startResendCountdown] = useResendCountdown();
  const hasPasskeySupport = usePasskeySupport();
  // Not before the session has loaded: the next page would see nobody signed in and send them back here
  useRedirect(isSignedIn, returnTo);

  const mailCode = async (address: string, messages: ActionMessages, buttonName?: string) => {
    const isSent = await run(() => sendCode(address), messages, { buttonName });
    if (!isSent) {
      return;
    }
    setEmail(address);
    setIsCodeSent(true);
    startResendCountdown();
  };
  /** `authenticate` tells the email they came in with. */
  const signIn = (authenticate: () => Promise<string>, buttonName?: string) => {
    const authenticateAndLoad = async () => {
      const signedInEmail = await authenticate();
      await refresh();
      return signedInEmail;
    };
    void run(authenticateAndLoad, SIGNED_IN, { buttonName });
  };
  const changeEmail = () => {
    setIsCodeSent(false);
    clearError();
  };

  return (
    <SignInScreen
      storeName={storeName}
      lookAroundHref={getLookAroundHref(storeName, returnTo)}
      isCodeSent={isCodeSent}
      email={email}
      // Signed in, the next page is on its way
      busy={busy || viewer !== null}
      pressed={pressed}
      error={error}
      hasPasskeySupport={hasPasskeySupport}
      resendIn={resendIn}
      onSubmitEmail={(address) => void mailCode(address, codeMessages(address))}
      onSubmitCode={(code) => signIn(() => signInWithCode(email, code))}
      onResendCode={() => void mailCode(email, NEW_CODE_MESSAGES, BUTTON_NAME.RESEND)}
      onChangeEmail={changeEmail}
      onUsePasskey={() => signIn(signInWithPasskey, BUTTON_NAME.PASSKEY)}
    />
  );
};

/** Explore is open to all; the tickets it could also lead to are not. A store's own pages already have their way back. */
const getLookAroundHref = (storeName: string | null, returnTo: string): string | null => {
  if (storeName !== null) {
    return null;
  }
  return returnTo.startsWith(ROUTE.EXPLORE) ? returnTo : ROUTE.EXPLORE;
};
