'use client';
import { useState } from 'react';
import { SIGN_IN_CODE_LENGTH } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { BUTTON_NAME } from '@/common/constants/buttons';
import { BUTTON_SIZE, BUTTON_TONE } from '@/common/constants/looks';
import { formatCountdown } from '@/common/helpers/format';
import type { CodeStepProps } from '@/modules/auth/types/components';

const INPUT_ID = 'code';

export const CodeStep = (props: CodeStepProps) => {
  const { email, busy, pressed, onSubmitCode } = props;
  const [code, setCode] = useState('');
  const isComplete = code.length === SIGN_IN_CODE_LENGTH;

  const handleType = (typed: string) => {
    const digits = typed.replace(/\D/g, '').slice(0, SIGN_IN_CODE_LENGTH);
    setCode(digits);
    if (digits.length === SIGN_IN_CODE_LENGTH && digits !== code) {
      onSubmitCode(digits);
    }
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (isComplete) {
          onSubmitCode(code);
        }
      }}
    >
      <label htmlFor={INPUT_ID} className="mb-4 block text-lg leading-snug">
        Enter the {SIGN_IN_CODE_LENGTH}-digit code sent to{' '}
        <strong className="font-bold break-words">{email}</strong>
      </label>
      <CodeInput code={code} readOnly={busy} onType={handleType} />
      <Button
        type="submit"
        tone={BUTTON_TONE.PRIMARY}
        busy={busy && !pressed}
        disabled={busy || !isComplete}
        className="mt-5 w-full"
      >
        Sign in
      </Button>
      <NoCodeButtons {...props} />
    </form>
  );
};

/** One real input under drawn boxes, so paste, autofill and screen readers all just work. */
const CodeInput = ({
  code,
  readOnly,
  onType,
}: {
  code: string;
  readOnly: boolean;
  onType(typed: string): void;
}) => (
  <div className="code relative rounded-lg">
    <div aria-hidden className="grid grid-cols-8 gap-1.5">
      {Array.from({ length: SIGN_IN_CODE_LENGTH }, (_, position) => (
        <span
          key={position}
          data-next={position === code.length || undefined}
          className="display grid h-15 place-items-center rounded-md bg-[#050406] text-3xl shadow-[inset_0_2px_6px_rgb(0_0_0/.9),0_0_0_1px_rgb(255_255_255/.36)] data-next:shadow-[inset_0_-3px_0_var(--color-rani),0_0_0_1px_rgb(255_255_255/.36)]"
        >
          {code[position]}
        </span>
      ))}
    </div>
    <input
      id={INPUT_ID}
      value={code}
      onChange={(event) => onType(event.target.value)}
      inputMode="numeric"
      autoComplete="one-time-code"
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- the only thing to do on this step
      autoFocus
      readOnly={readOnly}
      className="absolute inset-0 size-full cursor-text bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent"
    />
  </div>
);

const NoCodeButtons = ({ busy, pressed, resendIn, onResendCode, onChangeEmail }: CodeStepProps) => (
  <div className="mt-5 grid grid-cols-2 gap-3">
    <Button size={BUTTON_SIZE.SMALL} onClick={onChangeEmail}>
      Change email
    </Button>
    <Button
      size={BUTTON_SIZE.SMALL}
      onClick={onResendCode}
      busy={busy && pressed === BUTTON_NAME.RESEND}
      disabled={resendIn > 0 || busy}
    >
      <span className="figures">
        {resendIn > 0 ? `New code in ${formatCountdown(resendIn)}` : 'Send a new code'}
      </span>
    </Button>
  </div>
);
