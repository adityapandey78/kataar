'use client';
import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { Button } from '@/common/components/button';
import { Field } from '@/common/components/field';
import { Key, Mail } from '@/common/components/icons';
import { TextLink } from '@/common/components/text-link';
import { BUTTON_NAME } from '@/common/constants/buttons';
import { BUTTON_SIZE, BUTTON_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { LOGGED_IN } from '@/common/helpers/account-says';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAction } from '@/common/hooks/use-action';
import { useAnswer } from '@/common/hooks/use-answer';
import { accountQuestion, signInWithPassword } from '@/common/services/account';
import { CodeEntrance } from '@/modules/auth/components/code-entrance';
import { Entrance } from '@/modules/auth/components/entrance';
import { LOGIN_STEP } from '@/modules/auth/constants/steps';
import { codeSent } from '@/modules/auth/helpers/says';
import { sendCode, signInWithPasskey } from '@/modules/auth/services/auth-api';

export const LoginPage = ({ returnTo }: { returnTo: string }) => {
  const { data: account } = useAnswer(accountQuestion);
  const { busy, pressed, error, run } = useAction(explainAuth);
  const [step, setStep] = useState<typeof LOGIN_STEP.PASSWORD | typeof LOGIN_STEP.CODE>(
    LOGIN_STEP.PASSWORD,
  );
  const [email, setEmail] = useState('');
  const emailField = useRef<HTMLInputElement>(null);

  // A full page load, so nothing on the next page remembers being signed out.
  const enter = () => window.location.assign(returnTo);
  const signedIn = Boolean(account);
  useEffect(() => {
    if (signedIn) {
      window.location.replace(returnTo);
    }
  }, [signedIn, returnTo]);

  if (step === LOGIN_STEP.CODE) {
    return (
      <CodeEntrance
        email={email}
        onSignedIn={enter}
        onChangeEmail={() => setStep(LOGIN_STEP.PASSWORD)}
      />
    );
  }

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get('password'));
    void run(() => signInWithPassword(email, password).then(() => email), LOGGED_IN, {
      leave: enter,
    });
  };
  const mailCode = () => {
    if (!emailField.current!.reportValidity()) {
      return;
    }
    void run(() => sendCode(email), codeSent(email), { button: BUTTON_NAME.EMAIL_CODE }).then(
      (sent) => sent && setStep(LOGIN_STEP.CODE),
    );
  };
  return (
    <Entrance
      title="Log in to your store"
      error={error}
      footer={
        <>
          New to Kataar?{' '}
          <TextLink href={`${ROUTE.SIGNUP}?next=${encodeURIComponent(returnTo)}`}>
            Open a store
          </TextLink>
        </>
      }
    >
      {/* `post` for a browser that runs no code of ours: it would put the password into the address */}
      <form method="post" onSubmit={submit} className="grid gap-5">
        <Field
          ref={emailField}
          label="Email"
          name="email"
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value.trim())}
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
        />
        <Field
          label="Password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          hint={
            <TextLink href="/forgot-password" className="inline-flex min-h-11 items-center">
              Forgot it, or never had one?
            </TextLink>
          }
        />
        <Button type="submit" tone={BUTTON_TONE.PRIMARY} busy={busy && !pressed} disabled={busy}>
          Log in
        </Button>
      </form>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Button
          size={BUTTON_SIZE.SMALL}
          busy={busy && pressed === BUTTON_NAME.EMAIL_CODE}
          disabled={busy}
          onClick={mailCode}
        >
          <Mail />
          Email me a code
        </Button>
        <Button
          size={BUTTON_SIZE.SMALL}
          busy={busy && pressed === BUTTON_NAME.PASSKEY}
          disabled={busy}
          onClick={() =>
            void run(signInWithPasskey, LOGGED_IN, { button: BUTTON_NAME.PASSKEY, leave: enter })
          }
        >
          <Key />
          Use a passkey
        </Button>
      </div>
    </Entrance>
  );
};
