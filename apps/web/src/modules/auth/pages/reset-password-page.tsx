'use client';
import { useState, type SubmitEvent } from 'react';
import { MIN_PASSWORD_LENGTH } from '@kataar/shared';
import { Button, ButtonLink } from '@/common/components/button';
import { Field } from '@/common/components/field';
import { TextLink } from '@/common/components/text-link';
import { BUTTON_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAction } from '@/common/hooks/use-action';
import { Entrance } from '@/modules/auth/components/entrance';
import { NEW_PASSWORD_MESSAGES } from '@/modules/auth/helpers/auth-messages';
import { readField } from '@/modules/auth/helpers/read-field';
import { resetPassword } from '@/modules/auth/services/auth-api';

export const ResetPasswordPage = () => {
  const { busy, error, run } = useAction(explainAuth);
  const [isSaved, setIsSaved] = useState(false);

  if (isSaved) {
    return (
      <Entrance title="Your password is changed" progress={1}>
        <p className="mb-6 text-lg leading-snug">
          Every device is signed out. Log in with the new one.
        </p>
        <ButtonLink href={ROUTE.LOGIN} tone={BUTTON_TONE.PRIMARY} className="w-full">
          Log in
        </ButtonLink>
      </Entrance>
    );
  }

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const newPassword = readField(event.currentTarget, 'password');
    void run(() => resetPassword(readToken(), newPassword), NEW_PASSWORD_MESSAGES).then(setIsSaved);
  };
  return (
    <Entrance
      title="Choose a new password"
      progress={0.6}
      error={error}
      footer={<TextLink href={ROUTE.FORGOT_PASSWORD}>Ask for a new link</TextLink>}
    >
      {/* `post` as on the login page, to keep the password out of the address */}
      <form method="post" onSubmit={handleSubmit} className="grid gap-5">
        <Field
          label="New password"
          name="password"
          type="password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          autoComplete="new-password"
          hint={`At least ${MIN_PASSWORD_LENGTH} characters. A few words in a row work well.`}
        />
        <Button type="submit" tone={BUTTON_TONE.PRIMARY} busy={busy}>
          Save it
        </Button>
      </form>
    </Entrance>
  );
};

/** From the link in the email. It stands after the #, so that it never reached a server's log. */
const readToken = (): string =>
  new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
