'use client';
import type { CSSProperties, SubmitEvent } from 'react';
import { Button } from '@/common/components/button';
import { Help } from '@/common/components/controls';
import { Field } from '@/common/components/field';
import { Key, Mail } from '@/common/components/icons';
import { Notice } from '@/common/components/notice';
import { Queue } from '@/common/components/queue';
import { ActionLink } from '@/common/components/text-button';
import { BUTTON_NAME } from '@/common/constants/buttons';
import { BUTTON_TONE, NOTICE_TONE } from '@/common/constants/looks';
import { CodeStep } from '@/modules/auth/components/code-step';
import { SIGN_IN_STEP } from '@/modules/auth/constants/steps';
import type { SignInScreenProps } from '@/modules/auth/types/auth';

export const SignInScreen = (props: SignInScreenProps) => {
  const { storeName, lookAroundHref, step, error } = props;
  return (
    <div className="ambient" style={{ '--glow': '#7a1240', '--glow-x': '20%' } as CSSProperties}>
      <div className="mx-auto grid max-w-[84rem] gap-12 px-5 pt-28 lg:grid-cols-[minmax(0,1fr)_27rem] lg:items-end lg:gap-20 lg:px-10 lg:pt-[22vh]">
        <div>
          <h1 className="display text-[clamp(3.75rem,11vw,10rem)]">
            {step === SIGN_IN_STEP.EMAIL ? 'Sign in' : 'Check your email'}
          </h1>
          {/* The line gets shorter as you go */}
          <Queue
            total={32}
            left={step === SIGN_IN_STEP.EMAIL ? 32 : 12}
            className="mt-8 max-w-xl lg:mt-12 lg:h-7"
          />
        </div>
        <div className="rise" key={step}>
          {error && (
            <div className="mb-6">
              <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>
            </div>
          )}
          {step === SIGN_IN_STEP.EMAIL ? <EmailStep {...props} /> : <CodeStep {...props} />}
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

const EmailStep = ({
  email,
  busy,
  pressed,
  passkeysSupported,
  onEmail,
  onPasskey,
}: SignInScreenProps) => {
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    onEmail(String(new FormData(event.currentTarget).get('email')).trim());
  };
  return (
    <>
      <form onSubmit={submit}>
        <Field
          label="Email"
          name="email"
          type="email"
          required
          defaultValue={email}
          autoComplete="username webauthn"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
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
      {passkeysSupported && (
        <div className="mt-5 flex items-center gap-1">
          <Button
            onClick={onPasskey}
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
      )}
    </>
  );
};
