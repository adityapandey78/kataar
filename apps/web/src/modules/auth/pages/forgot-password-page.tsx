'use client';
import { useState, type SubmitEvent } from 'react';
import { Button } from '@/common/components/button';
import { Mail } from '@/common/components/icons';
import { TextLink } from '@/common/components/text-link';
import { BUTTON_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAction } from '@/common/hooks/use-action';
import { EmailField } from '@/modules/auth/components/email-field';
import { Entrance } from '@/modules/auth/components/entrance';
import { resetLinkMessages } from '@/modules/auth/helpers/auth-messages';
import { readField } from '@/modules/auth/helpers/read-field';
import { requestPasswordReset } from '@/modules/auth/services/auth-api';

export const ForgotPasswordPage = () => {
  const { busy, error, run } = useAction(explainAuth);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const loginLink = <TextLink href={ROUTE.LOGIN}>Back to log in</TextLink>;

  if (sentTo) {
    return (
      <Entrance title="Check your email" progress={0.6} footer={loginLink}>
        <p className="text-lg leading-snug">
          If <strong className="break-words">{sentTo}</strong> has an account, a link to choose a
          new password is on its way. It works once, for an hour.
        </p>
      </Entrance>
    );
  }

  const mailLink = async (email: string) => {
    const isSent = await run(() => requestPasswordReset(email), resetLinkMessages(email));
    if (isSent) {
      setSentTo(email);
    }
  };
  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    void mailLink(readField(event.currentTarget, 'email').trim());
  };
  return (
    <Entrance title="Forgot it? It happens" error={error} footer={loginLink}>
      <form onSubmit={handleSubmit} className="grid gap-5">
        <EmailField />
        <Button type="submit" tone={BUTTON_TONE.PRIMARY} busy={busy}>
          <Mail />
          Email me a link
        </Button>
      </form>
    </Entrance>
  );
};
