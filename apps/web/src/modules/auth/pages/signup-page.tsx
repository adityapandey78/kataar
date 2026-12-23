'use client';
import { useState, type SubmitEvent } from 'react';
import { MAX_PERSON_NAME } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Field } from '@/common/components/field';
import { TextLink } from '@/common/components/text-link';
import { explainAuth } from '@/common/helpers/auth-message';
import { loginPath } from '@/common/helpers/sign-in-path';
import { useAction } from '@/common/hooks/use-action';
import { rename } from '@/common/services/account';
import { CodeEntrance } from '@/modules/auth/components/code-entrance';
import { Entrance } from '@/modules/auth/components/entrance';
import { sendCode } from '@/modules/auth/services/auth-api';

/** No password here: whoever set one before the address is proven would keep it. It can be added in the settings. */
export function SignupPage({ returnTo }: { returnTo: string }) {
  const { busy, error, run } = useAction(explainAuth);
  const [person, setPerson] = useState({ name: '', email: '' });
  const [step, setStep] = useState<'details' | 'code'>('details');

  if (step === 'code') {
    const enter = async () => {
      await rename(person.name);
      window.location.assign(returnTo);
    };
    return <CodeEntrance email={person.email} onSignedIn={enter} onChangeEmail={() => setStep('details')} />;
  }

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = { name: String(form.get('name')).trim(), email: String(form.get('email')).trim() };
    setPerson(next);
    void run(() => sendCode(next.email)).then((sent) => sent && setStep('code'));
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
        <Field label="Your name" name="name" required pattern=".*\S.*" maxLength={MAX_PERSON_NAME} defaultValue={person.name} autoComplete="name" />
        <Field label="Work email" name="email" type="email" required defaultValue={person.email} autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} hint="We send a code to it. No password to make up." />
        <Button type="submit" tone="rani" busy={busy}>
          Email me a code
        </Button>
      </form>
    </Entrance>
  );
}
