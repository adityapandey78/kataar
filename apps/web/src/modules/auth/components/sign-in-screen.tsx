'use client';
import type { CSSProperties, SubmitEvent } from 'react';
import { Button } from '@/common/components/button';
import { Help } from '@/common/components/controls';
import { Key, Mail } from '@/common/components/icons';
import { Notice } from '@/common/components/notice';
import { Queue } from '@/common/components/queue';
import { ActionLink } from '@/common/components/text-button';
import { BUTTON_NAME } from '@/common/constants/buttons';
import { BUTTON_TONE, NOTICE_TONE } from '@/common/constants/looks';
import { CodeStep } from '@/modules/auth/components/code-step';
import { EmailField } from '@/modules/auth/components/email-field';
import { readField } from '@/modules/auth/helpers/read-field';
import type { SignInScreenProps } from '@/modules/auth/types/components';

const GLOW = { '--glow': '#7a1240', '--glow-x': '20%' } as CSSProperties;

export const SignInScreen = (props: SignInScreenProps) => {
  const { storeName, lookAroundHref, isCodeSent, error } = props;
  const title = isCodeSent ? 'Check your email' : 'Sign in';
  return (
    <div className="ambient" style={GLOW}>
      <div className="mx-auto grid max-w-[84rem] gap-12 px-5 pt-28 lg:grid-cols-[minmax(0,1fr)_27rem] lg:items-end lg:gap-20 lg:px-10 lg:pt-[22vh]">
        <div>
          <h1 className="display text-[clamp(3.75rem,11vw,10rem)]">{title}</h1>
          <Queue total={32} left={isCodeSent ? 12 : 32} className="mt-8 max-w-xl lg:mt-12 lg:h-7" />
        </div>
        <div className="rise" key={title}>
          {error && (
            <div className="mb-6">
              <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>
            </div>
          )}
          {isCodeSent ? <CodeStep {...props} /> : <EmailStep {...props} />}
          {lookAroundHref && (
            <ActionLink href={lookAroundHref} className="mt-5">
              Look around first
            </ActionLink>
          )}
          <p className={`${lookAroundHref ? 'mt-3' : 'mt-8'} text-[0.9375rem] text-faint`}>
            Your tickets {storeName && `from ${storeName} `}are kept under this email address.
          </p>
        </div>
      </div>
    </div>
  );
};

const EmailStep = (props: SignInScreenProps) => {
  const { email, busy, pressed, hasPasskeySupport, onSubmitEmail } = props;
  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmitEmail(readField(event.currentTarget, 'email').trim());
  };
  return (
    <>
      <form onSubmit={handleSubmit}>
        <EmailField
          defaultValue={email}
          autoComplete="username webauthn"
          placeholder="you@example.com"
          className="placeholder:text-faint"
        />
        <Button
          type="submit"
          tone={BUTTON_TONE.PRIMARY}
          busy={busy && !pressed}
          disabled={busy}
          className="mt-4 w-full"
        >
          <Mail />
          Email me a code
        </Button>
      </form>
      {hasPasskeySupport && <PasskeyButton {...props} />}
    </>
  );
};

const PasskeyButton = ({ busy, pressed, onUsePasskey }: SignInScreenProps) => (
  <div className="mt-5 flex items-center gap-1">
    <Button
      onClick={onUsePasskey}
      busy={busy && pressed === BUTTON_NAME.PASSKEY}
      disabled={busy}
      className="grow"
    >
      <Key />
      Use a passkey
    </Button>
    <Help about="a passkey">
      Sign in with your face, finger or screen lock instead of a code. You can add one in My
      tickets.
    </Help>
  </div>
);
