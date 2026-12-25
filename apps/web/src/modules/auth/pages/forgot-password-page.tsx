'use client';
import { useState, type SubmitEvent } from 'react';
import { Button } from '@/common/components/button';
import { Field } from '@/common/components/field';
import { Mail } from '@/common/components/icons';
import { TextLink } from '@/common/components/text-link';
import { BUTTON_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAction } from '@/common/hooks/use-action';
import { Entrance } from '@/modules/auth/components/entrance';
import { resetLinkSent } from '@/modules/auth/helpers/says';
import { requestPasswordReset } from '@/modules/auth/services/auth-api';

export const ForgotPasswordPage = () => {
  const { busy, error, run } = useAction(explainAuth);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('email')).trim();
    void run(() => requestPasswordReset(email), resetLinkSent(email)).then(
      (sent) => sent && setSentTo(email),
    );
  };
  const back = <TextLink href={ROUTE.LOGIN}>Back to log in</TextLink>;

  if (sentTo) {
    return (
      <Entrance title="Check your email" progress={0.6} footer={back}>
        <p className="text-lg leading-snug">
          If <strong className="break-words">{sentTo}</strong> has an account, a link to choose a
          new password is on its way. It works once, for an hour.
        </p>
      </Entrance>
    );
  }
  return (
    <Entrance title="Forgot it? It happens" error={error} footer={back}>
      <form onSubmit={submit} className="grid gap-5">
        <Field
          label="Email"
          name="email"
          type="email"
          required
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
        />
        <Button type="submit" tone={BUTTON_TONE.PRIMARY} busy={busy}>
          <Mail />
          Email me a link
        </Button>
      </form>
    </Entrance>
  );
};
