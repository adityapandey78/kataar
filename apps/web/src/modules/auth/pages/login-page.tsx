'use client';
import { useRef, useState } from 'react';
import { TextLink } from '@/common/components/text-link';
import { BUTTON_NAME } from '@/common/constants/buttons';
import { LOGGED_IN } from '@/common/helpers/account-messages';
import { explainAuth } from '@/common/helpers/auth-message';
import { signupPath } from '@/common/helpers/sign-in-path';
import { useAction } from '@/common/hooks/use-action';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { accountQuery, signInWithPassword } from '@/common/services/account';
import { CodeEntrance } from '@/modules/auth/components/code-entrance';
import { Entrance } from '@/modules/auth/components/entrance';
import { OtherWaysIn, PasswordForm } from '@/modules/auth/components/login-forms';
import { codeMessages } from '@/modules/auth/helpers/auth-messages';
import { useRedirect } from '@/modules/auth/hooks/use-redirect';
import { sendCode, signInWithPasskey } from '@/modules/auth/services/auth-api';

export const LoginPage = ({ returnTo }: { returnTo: string }) => {
  const { data: account } = useApiQuery(accountQuery);
  const { busy, pressed, error, run } = useAction(explainAuth);
  const [isCodeSent, setIsCodeSent] = useState(false);
  const [email, setEmail] = useState('');
  const emailRef = useRef<HTMLInputElement>(null);
  useRedirect(Boolean(account), returnTo);

  // A full page load, so that nothing on the next page remembers being signed out
  const openNextPage = () => window.location.assign(returnTo);

  if (isCodeSent) {
    return (
      <CodeEntrance
        email={email}
        onSignedIn={openNextPage}
        onChangeEmail={() => setIsCodeSent(false)}
      />
    );
  }

  const logInWithPassword = (password: string) =>
    void run(() => signInWithPassword(email, password).then(() => email), LOGGED_IN, {
      navigate: openNextPage,
    });
  const logInWithPasskey = () =>
    void run(signInWithPasskey, LOGGED_IN, {
      buttonName: BUTTON_NAME.PASSKEY,
      navigate: openNextPage,
    });
  const mailCode = async () => {
    if (!emailRef.current!.reportValidity()) {
      return;
    }
    const isSent = await run(() => sendCode(email), codeMessages(email), {
      buttonName: BUTTON_NAME.EMAIL_CODE,
    });
    setIsCodeSent(isSent);
  };

  return (
    <Entrance
      title="Log in to your store"
      error={error}
      footer={
        <>
          New to Kataar? <TextLink href={signupPath(returnTo)}>Open a store</TextLink>
        </>
      }
    >
      <PasswordForm
        emailRef={emailRef}
        email={email}
        busy={busy}
        pressed={pressed}
        onChangeEmail={setEmail}
        onSubmitPassword={logInWithPassword}
      />
      <OtherWaysIn
        busy={busy}
        pressed={pressed}
        onMailCode={() => void mailCode()}
        onUsePasskey={logInWithPasskey}
      />
    </Entrance>
  );
};
