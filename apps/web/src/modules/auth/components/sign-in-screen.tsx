'use client';

import type { CSSProperties, SubmitEvent } from 'react';
import { Button } from '@/common/components/button';
import { Notice } from '@/common/components/notice';
import { Queue } from '@/common/components/queue';
import { ActionLink } from '@/common/components/text-button';
import { CodeStep } from '@/modules/auth/components/code-step';
import type { SignInScreenProps } from '@/modules/auth/types';

export function SignInScreen(props: SignInScreenProps) {
  const { storeName, lookAroundHref, step, error } = props;
  return (
    <div className="ambient" style={{ '--glow': '#7a1240', '--glow-x': '20%' } as CSSProperties}>
      <div className="mx-auto grid max-w-[84rem] gap-12 px-5 pt-28 lg:grid-cols-[minmax(0,1fr)_27rem] lg:items-end lg:gap-20 lg:px-10 lg:pt-[22vh]">
        <div>
          <h1 className="display text-[clamp(3.75rem,11vw,10rem)]">{step === 'email' ? 'Step into line' : 'Check your email'}</h1>
          {/* The line gets shorter as you go */}
          <Queue total={32} left={step === 'email' ? 32 : 12} className="mt-8 max-w-xl lg:mt-12 lg:h-7" />
        </div>
        <div className="rise" key={step}>
          {error && (
            <div className="mb-6">
              <Notice error>{error}</Notice>
            </div>
          )}
          {step === 'email' ? <EmailStep {...props} /> : <CodeStep {...props} />}
          {lookAroundHref && (
            <ActionLink href={lookAroundHref} className="mt-5">
              Look around first
            </ActionLink>
          )}
          <p className={`${lookAroundHref ? 'mt-3' : 'mt-8'} text-[0.9375rem] text-faint`}>Your tickets {storeName && `from ${storeName} `}are kept under this email address.</p>
        </div>
      </div>
    </div>
  );
}

function EmailStep({ email, busy, passkeysSupported, onEmail, onPasskey }: SignInScreenProps) {
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    onEmail(String(new FormData(event.currentTarget).get('email')).trim());
  };
  return (
    <>
      <form onSubmit={submit}>
        <label htmlFor="email" className="mb-2 block font-semibold">
          Email
        </label>
        {/* oxlint-disable-next-line jsx-a11y/autocomplete-valid -- `webauthn` is in the HTML standard; it offers passkeys in autofill */}
        <input id="email" name="email" type="email" required defaultValue={email} autoComplete="username webauthn" inputMode="email" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" className="field placeholder:text-faint" />
        <Button type="submit" tone="rani" busy={busy} className="mt-4 w-full">
          Email me a code
        </Button>
      </form>
      {passkeysSupported && (
        <Button onClick={onPasskey} disabled={busy} className="mt-5 w-full">
          Use a passkey
        </Button>
      )}
    </>
  );
}
