'use client';
import { useState } from 'react';
import { SIGN_IN_CODE_LENGTH } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { BUTTON_NAME } from '@/common/constants/buttons';
import { BUTTON_SIZE, BUTTON_TONE } from '@/common/constants/looks';
import { formatCountdown } from '@/common/helpers/format';
import type { CodeStepProps } from '@/modules/auth/types/auth';

export const CodeStep = ({
  email,
  busy,
  pressed,
  resendIn,
  onCode,
  onResend,
  onChangeEmail,
}: CodeStepProps) => {
  const [code, setCode] = useState('');
  const change = (typed: string) => {
    const digits = typed.replace(/\D/g, '').slice(0, SIGN_IN_CODE_LENGTH);
    setCode(digits);
    if (digits.length === SIGN_IN_CODE_LENGTH && digits !== code) {
      onCode(digits);
    }
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (code.length === SIGN_IN_CODE_LENGTH) {
          onCode(code);
        }
      }}
    >
      <label htmlFor="code" className="mb-4 block text-lg leading-snug">
        Enter the {SIGN_IN_CODE_LENGTH}-digit code sent to{' '}
        <strong className="font-bold break-words">{email}</strong>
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
      <Button
        type="submit"
        tone={BUTTON_TONE.PRIMARY}
        busy={busy && !pressed}
        disabled={busy || code.length < SIGN_IN_CODE_LENGTH}
        className="mt-5 w-full"
      >
        Sign in
      </Button>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Button size={BUTTON_SIZE.SMALL} onClick={onChangeEmail}>
          Change email
        </Button>
        <Button
          size={BUTTON_SIZE.SMALL}
          onClick={onResend}
          busy={busy && pressed === BUTTON_NAME.RESEND}
          disabled={resendIn > 0 || busy}
        >
          <span className="figures">
            {resendIn > 0 ? `New code in ${formatCountdown(resendIn)}` : 'Send a new code'}
          </span>
        </Button>
      </div>
    </form>
  );
};
