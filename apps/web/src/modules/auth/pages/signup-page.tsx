'use client';
import { useState, type SubmitEvent } from 'react';
import { MAX_PERSON_NAME } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Field } from '@/common/components/field';
import { Mail } from '@/common/components/icons';
import { TextLink } from '@/common/components/text-link';
import { BUTTON_TONE } from '@/common/constants/looks';
import { explainAuth } from '@/common/helpers/auth-message';
import { loginPath } from '@/common/helpers/sign-in-path';
import { useAction } from '@/common/hooks/use-action';
import { rename } from '@/common/services/account';
import { CodeEntrance } from '@/modules/auth/components/code-entrance';
import { Entrance } from '@/modules/auth/components/entrance';
import { SIGNUP_STEP } from '@/modules/auth/constants/steps';
import { codeSent } from '@/modules/auth/helpers/says';
import { sendCode } from '@/modules/auth/services/auth-api';

/** No password here: whoever set one before the address is proven would keep it. It can be added in the settings. */
export const SignupPage = ({ returnTo }: { returnTo: string }) => {
  const { busy, error, run } = useAction(explainAuth);
  const [person, setPerson] = useState({ name: '', email: '' });
  const [step, setStep] = useState<typeof SIGNUP_STEP.DETAILS | typeof SIGNUP_STEP.CODE>(
    SIGNUP_STEP.DETAILS,
  );

  if (step === SIGNUP_STEP.CODE) {
    const enter = async () => {
      // They are in, whatever becomes of the name. Whoever has none is asked again before they open a store
      await rename(person.name).catch(() => undefined);
      window.location.assign(returnTo);
    };
    return (
      <CodeEntrance
        email={person.email}
        onSignedIn={enter}
        onChangeEmail={() => setStep(SIGNUP_STEP.DETAILS)}
      />
    );
  }

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = { name: String(form.get('name')).trim(), email: String(form.get('email')).trim() };
    setPerson(next);
    void run(() => sendCode(next.email), codeSent(next.email)).then(
      (sent) => sent && setStep(SIGNUP_STEP.CODE),
    );
  };
  return (
    <Entrance
      title="Open your store"
      error={error}
      footer={
        <>
          Already have an account? <TextLink href={loginPath(returnTo)}>Log in</TextLink>
        </>
      }
    >
      <form onSubmit={submit} className="grid gap-5">
        <Field
          label="Your name"
          name="name"
          required
          pattern=".*\S.*"
          maxLength={MAX_PERSON_NAME}
          defaultValue={person.name}
          autoComplete="name"
        />
        <Field
          label="Work email"
          name="email"
          type="email"
          required
          defaultValue={person.email}
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          hint="We send a code to it. No password to make up."
        />
        <Button type="submit" tone={BUTTON_TONE.PRIMARY} busy={busy}>
          <Mail />
          Email me a code
        </Button>
      </form>
    </Entrance>
  );
};
