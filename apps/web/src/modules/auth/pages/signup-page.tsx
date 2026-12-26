'use client';
import { useState } from 'react';
import { TextLink } from '@/common/components/text-link';
import { explainAuth } from '@/common/helpers/auth-message';
import { loginPath } from '@/common/helpers/sign-in-path';
import { useAction } from '@/common/hooks/use-action';
import { renameUser } from '@/common/services/account';
import { CodeEntrance } from '@/modules/auth/components/code-entrance';
import { Entrance } from '@/modules/auth/components/entrance';
import { SignupForm } from '@/modules/auth/components/signup-form';
import { codeMessages } from '@/modules/auth/helpers/auth-messages';
import { sendCode } from '@/modules/auth/services/auth-api';
import type { NewOrganizer } from '@/modules/auth/types/components';

/** No password here: whoever set one before the address is proven would keep it. It can be added in the settings. */
export const SignupPage = ({ returnTo }: { returnTo: string }) => {
  const { busy, error, run } = useAction(explainAuth);
  const [organizer, setOrganizer] = useState<NewOrganizer>({ name: '', email: '' });
  const [isCodeSent, setIsCodeSent] = useState(false);

  if (isCodeSent) {
    const saveNameAndGoOn = async () => {
      // They are in, whatever becomes of the name. Whoever has none is asked again before they open a store
      await renameUser(organizer.name).catch(() => undefined);
      window.location.assign(returnTo);
    };
    return (
      <CodeEntrance
        email={organizer.email}
        onSignedIn={saveNameAndGoOn}
        onChangeEmail={() => setIsCodeSent(false)}
      />
    );
  }

  const mailCode = async (details: NewOrganizer) => {
    setOrganizer(details);
    setIsCodeSent(await run(() => sendCode(details.email), codeMessages(details.email)));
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
      <SignupForm
        organizer={organizer}
        busy={busy}
        onSubmit={(details) => void mailCode(details)}
      />
    </Entrance>
  );
};
