'use client';

import { useState, type CSSProperties, type SubmitEvent } from 'react';
import { SIGN_IN_CODE_LENGTH } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Notice } from '@/common/components/notice';
import { Queue } from '@/common/components/queue';
import { formatCountdown } from '@/common/helpers/format';
import type { SignInScreenProps } from '@/modules/auth/types';


export function SignInScreen(props: SignInScreenProps) {
  const { storeName, step, error } = props;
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
          <p className="mt-8 text-[0.9375rem] text-faint">Your tickets from {storeName} are kept under this email address.</p>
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

function CodeStep({ email, busy, resendIn, onCode, onResend, onChangeEmail }: SignInScreenProps) {
  const [code, setCode] = useState('');
  const change = (typed: string) => {
    const digits = typed.replace(/\D/g, '').slice(0, SIGN_IN_CODE_LENGTH);
    setCode(digits);
    if (digits.length === SIGN_IN_CODE_LENGTH && digits !== code) onCode(digits);
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (code.length === SIGN_IN_CODE_LENGTH) onCode(code);
      }}
    >
      <label htmlFor="code" className="mb-4 block text-lg leading-snug">
        Enter the {SIGN_IN_CODE_LENGTH}-digit code sent to <strong className="font-bold break-words">{email}</strong>
      </label>
      {/* One real input under drawn boxes, so paste, autofill and screen readers all just work */}
      <div className="code relative rounded-lg">
        <div aria-hidden className="grid grid-cols-8 gap-1.5">
          {Array.from({ length: SIGN_IN_CODE_LENGTH }, (_, i) => (
            <span
              key={i}
              data-next={i === code.length || undefined}
              className="display grid h-15 place-items-center rounded-md bg-[#050406] text-3xl shadow-[inset_0_2px_6px_rgb(0_0_0/.9),0_0_0_1px_rgb(255_255_255/.36)] data-next:shadow-[inset_0_-3px_0_var(--color-rani),0_0_0_1px_rgb(255_255_255/.36)]"
            >
              {code[i]}
            </span>
          ))}
        </div>
        <input
          id="code"
          value={code}
          onChange={(event) => change(event.target.value)}
          inputMode="numeric"
          autoComplete="one-time-code"
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- the only thing to do on this step
          autoFocus
          readOnly={busy}
          className="absolute inset-0 size-full cursor-text bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent"
        />
      </div>
      <Button type="submit" tone="rani" busy={busy} disabled={code.length < SIGN_IN_CODE_LENGTH} className="mt-5 w-full">
        Sign in
      </Button>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Button size="small" onClick={onChangeEmail}>
          Change email
        </Button>
        <Button size="small" onClick={onResend} disabled={resendIn > 0 || busy}>
          <span className="figures">{resendIn > 0 ? `New code in ${formatCountdown(resendIn)}` : 'Send a new code'}</span>
        </Button>
      </div>
    </form>
  );
}
