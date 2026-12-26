import type { SubmitEvent } from 'react';
import { MAX_PERSON_NAME } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Field } from '@/common/components/field';
import { Mail } from '@/common/components/icons';
import { BUTTON_TONE } from '@/common/constants/looks';
import { EmailField } from '@/modules/auth/components/email-field';
import { readField } from '@/modules/auth/helpers/read-field';
import type { NewOrganizer } from '@/modules/auth/types/components';

export const SignupForm = ({
  organizer,
  busy,
  onSubmit,
}: {
  organizer: NewOrganizer;
  busy: boolean;
  onSubmit(organizer: NewOrganizer): void;
}) => {
  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit({
      name: readField(event.currentTarget, 'name').trim(),
      email: readField(event.currentTarget, 'email').trim(),
    });
  };
  return (
    <form onSubmit={handleSubmit} className="grid gap-5">
      <Field
        label="Your name"
        name="name"
        required
        pattern=".*\S.*"
        maxLength={MAX_PERSON_NAME}
        defaultValue={organizer.name}
        autoComplete="name"
      />
      <EmailField
        label="Work email"
        defaultValue={organizer.email}
        hint="We send a code to it. No password to make up."
      />
      <Button type="submit" tone={BUTTON_TONE.PRIMARY} busy={busy}>
        <Mail />
        Email me a code
      </Button>
    </form>
  );
};
