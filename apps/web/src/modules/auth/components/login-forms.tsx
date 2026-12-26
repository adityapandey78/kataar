import type { Ref, SubmitEvent } from 'react';
import { Button } from '@/common/components/button';
import { Field } from '@/common/components/field';
import { Key, Mail } from '@/common/components/icons';
import { TextLink } from '@/common/components/text-link';
import { BUTTON_NAME } from '@/common/constants/buttons';
import { BUTTON_SIZE, BUTTON_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { EmailField } from '@/modules/auth/components/email-field';
import { readField } from '@/modules/auth/helpers/read-field';
import type { LoginButtonState } from '@/modules/auth/types/components';

export const PasswordForm = ({
  emailRef,
  email,
  busy,
  pressed,
  onChangeEmail,
  onSubmitPassword,
}: LoginButtonState & {
  emailRef: Ref<HTMLInputElement>;
  email: string;
  onChangeEmail(email: string): void;
  onSubmitPassword(password: string): void;
}) => {
  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmitPassword(readField(event.currentTarget, 'password'));
  };
  return (
    // `post` for a browser that runs no code of ours: it would put the password into the address
    <form method="post" onSubmit={handleSubmit} className="grid gap-5">
      <EmailField
        ref={emailRef}
        value={email}
        onChange={(event) => onChangeEmail(event.target.value.trim())}
      />
      <Field
        label="Password"
        name="password"
        type="password"
        required
        autoComplete="current-password"
        hint={
          <TextLink href={ROUTE.FORGOT_PASSWORD} className="inline-flex min-h-11 items-center">
            Forgot it, or never had one?
          </TextLink>
        }
      />
      <Button type="submit" tone={BUTTON_TONE.PRIMARY} busy={busy && !pressed} disabled={busy}>
        Log in
      </Button>
    </form>
  );
};

export const OtherWaysIn = ({
  busy,
  pressed,
  onMailCode,
  onUsePasskey,
}: LoginButtonState & { onMailCode(): void; onUsePasskey(): void }) => (
  <div className="mt-5 grid grid-cols-2 gap-3">
    <Button
      size={BUTTON_SIZE.SMALL}
      busy={busy && pressed === BUTTON_NAME.EMAIL_CODE}
      disabled={busy}
      onClick={onMailCode}
    >
      <Mail />
      Email me a code
    </Button>
    <Button
      size={BUTTON_SIZE.SMALL}
      busy={busy && pressed === BUTTON_NAME.PASSKEY}
      disabled={busy}
      onClick={onUsePasskey}
    >
      <Key />
      Use a passkey
    </Button>
  </div>
);
